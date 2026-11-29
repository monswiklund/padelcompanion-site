import type { IncomingMessage, ServerResponse } from 'node:http';
import { getClientIp } from '../utils/clientIp.ts';
import { parsePositiveInt } from '../utils/pgConfig.ts';

interface RateLimitInfo {
	count: number;
	resetTime: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_READ_MAX = 3_600;
const DEFAULT_WRITE_MAX = 100;
const DEFAULT_CREATE_MAX = 20;
const DEFAULT_MAX_KEYS = 10_000;

const limits = new Map<string, RateLimitInfo>();
let pruneTimer: ReturnType<typeof setInterval> | null = null;

function pruneExpiredLimits(now: number): void {
	for (const [key, entry] of limits) {
		if (now > entry.resetTime) {
			limits.delete(key);
		}
	}
}

function ensurePruneTimer(): void {
	if (pruneTimer) return;
	const intervalMs = parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, DEFAULT_WINDOW_MS);
	pruneTimer = setInterval(() => {
		pruneExpiredLimits(Date.now());
	}, intervalMs);
	pruneTimer.unref();
}

function getPathname(rawUrl: string | undefined): string {
	try {
		return new URL(rawUrl || '/', 'http://localhost').pathname;
	} catch {
		return '/';
	}
}

export function resetRateLimiter(): void {
	limits.clear();
}

export function stopRateLimiter(): void {
	if (pruneTimer) {
		clearInterval(pruneTimer);
		pruneTimer = null;
	}
	limits.clear();
}

export function rateLimiter(req: IncomingMessage, res: ServerResponse, next: () => void) {
	ensurePruneTimer();

	const ip = getClientIp(req);
	const now = Date.now();
	const windowMs = parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, DEFAULT_WINDOW_MS);
	const maxKeys = parsePositiveInt(process.env.RATE_LIMIT_MAX_KEYS, DEFAULT_MAX_KEYS);
	const pathname = getPathname(req.url);

	// A venue's players can share one IP and poll the draw every few seconds.
	const isLiveRead =
		req.method === 'GET' &&
		/^\/api\/tournament-sessions\/[a-z0-9_-]+(?:\/reports)?$/i.test(pathname);
	const isSessionCreate = req.method === 'POST' && pathname === '/api/tournament-sessions';

	let bucket: string;
	let maxRequests: number;
	if (isSessionCreate) {
		bucket = `create:${ip}`;
		maxRequests = parsePositiveInt(process.env.RATE_LIMIT_CREATE_MAX, DEFAULT_CREATE_MAX);
	} else if (isLiveRead) {
		bucket = `live-read:${ip}`;
		maxRequests = parsePositiveInt(process.env.RATE_LIMIT_READ_MAX, DEFAULT_READ_MAX);
	} else {
		bucket = `write:${ip}`;
		maxRequests = parsePositiveInt(
			process.env.RATE_LIMIT_WRITE_MAX || process.env.RATE_LIMIT_MAX,
			DEFAULT_WRITE_MAX
		);
	}

	let info = limits.get(bucket);

	if (!info || now > info.resetTime) {
		if (!info && limits.size >= maxKeys) {
			pruneExpiredLimits(now);
			while (limits.size >= maxKeys) {
				const oldestKey = limits.keys().next().value;
				if (oldestKey === undefined) break;
				limits.delete(oldestKey);
			}
		}
		info = { count: 0, resetTime: now + windowMs };
		limits.set(bucket, info);
	}

	info.count++;

	if (info.count > maxRequests) {
		const retryAfterSeconds = Math.max(1, Math.ceil((info.resetTime - now) / 1000));
		res.statusCode = 429;
		res.setHeader('Retry-After', String(retryAfterSeconds));
		res.setHeader('Content-Type', 'application/json');
		res.setHeader('Cache-Control', 'no-store');
		res.setHeader('X-Content-Type-Options', 'nosniff');
		res.end(JSON.stringify({ error: 'Too many requests' }));
		return;
	}

	next();
}
