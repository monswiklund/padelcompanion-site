import './loadEnv.ts';
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { rateLimiter, stopRateLimiter } from './middleware/rateLimiter.ts';
import {
	handleCreateSession,
	handleGetSession,
	handleReports,
	handleUpdateSession
} from './routes/tournament.ts';
import { closeSessionStore, getSessionStore } from './services/sessionStore.ts';
import { getClientIp } from './utils/clientIp.ts';
import { parsePositiveInt } from './utils/pgConfig.ts';

const PORT = parsePositiveInt(process.env.PORT, 8787);
const DEFAULT_BODY_LIMIT = 1_048_576; // 1MB
// Bound expansion separately while allowing large draws within the existing transport limit.
const MAX_DECOMPRESSED_BODY_BYTES = 32 * 1_048_576;
const decompressGzip = promisify(gunzip);

class HttpError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
		this.name = 'HttpError';
	}
}

function getBodyLimit(): number {
	return parsePositiveInt(process.env.BODY_LIMIT_BYTES, DEFAULT_BODY_LIMIT);
}

function setSecurityHeaders(res: ServerResponse): void {
	res.setHeader('Cache-Control', 'no-store');
	res.setHeader('X-Content-Type-Options', 'nosniff');
}

function applyCorsHeaders(req: IncomingMessage, res: ServerResponse): void {
	const rawAllowlist = process.env.CORS_ALLOWED_ORIGINS?.trim();
	const allowlist = rawAllowlist
		? rawAllowlist
				.split(',')
				.map((entry) => entry.trim())
				.filter(Boolean)
		: [];

	if (allowlist.includes('*') || (!rawAllowlist && process.env.NODE_ENV !== 'production')) {
		res.setHeader('Access-Control-Allow-Origin', '*');
	} else {
		res.setHeader('Vary', 'Origin');
		const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
		if (origin && allowlist.includes(origin)) {
			res.setHeader('Access-Control-Allow-Origin', origin);
		}
	}

	res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
	res.setHeader(
		'Access-Control-Allow-Headers',
		'Content-Type, Authorization, X-Session-Token, Content-Encoding, X-Compact-Byes'
	);
}

function parseRequestUrl(rawUrl: string | undefined): URL {
	const value = rawUrl || '/';
	// Reject protocol-relative paths such as //evil.com/path before parsing against localhost.
	if (value.startsWith('//')) {
		throw new HttpError(400, 'Invalid request URL');
	}
	try {
		return new URL(value, 'http://localhost');
	} catch {
		throw new HttpError(400, 'Invalid request URL');
	}
}

function decodePathSegment(segment: string): string {
	try {
		return decodeURIComponent(segment);
	} catch {
		throw new HttpError(400, 'Invalid URL encoding');
	}
}

function extractSessionToken(req: IncomingMessage): string {
	const auth = req.headers.authorization;
	if (typeof auth === 'string') {
		const match = auth.trim().match(/^Bearer\s+(\S+)$/i);
		return match ? match[1] : '';
	}
	const headerToken = req.headers['x-session-token'];
	return typeof headerToken === 'string' ? headerToken.trim() : '';
}

function handleError(req: IncomingMessage, res: ServerResponse, error: unknown): void {
	console.error('Request error:', error);
	const rawStatus =
		error &&
		typeof error === 'object' &&
		'status' in error &&
		typeof (error as { status: unknown }).status === 'number'
			? (error as { status: number }).status
			: 500;
	const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
	const isClientError = status >= 400 && status < 500;
	const message =
		isClientError && error instanceof Error && error.message
			? error.message
			: isClientError
				? 'Bad Request'
				: 'Internal Server Error';

	res.statusCode = status;
	if (status === 413) {
		res.setHeader('Connection', 'close');
		res.on('finish', () => {
			if (!req.destroyed) req.destroy();
		});
	}
	sendJson(res, { error: message });
}

export const requestHandler = async (req: IncomingMessage, res: ServerResponse) => {
	setSecurityHeaders(res);
	applyCorsHeaders(req, res);

	if (req.method === 'OPTIONS') {
		res.statusCode = 204;
		res.end();
		return;
	}

	let url: URL;
	try {
		url = parseRequestUrl(req.url);
	} catch (error) {
		handleError(req, res, error);
		return;
	}

	const path = url.pathname;

	// Health Check is exempt from rate limiting so proxy/container probes never get throttled.
	if (path === '/api/health') {
		try {
			const store = getSessionStore();
			const healthy = await store.healthCheck();
			res.statusCode = healthy ? 200 : 503;
			sendJson(res, {
				status: healthy ? 'ok' : 'error',
				storage: store.kind
			});
		} catch (error) {
			handleError(req, res, error);
		}
		return;
	}

	// Rate Limiting
	rateLimiter(req, res, async () => {
		try {
			// POST /api/tournament-sessions
			if (path === '/api/tournament-sessions' && req.method === 'POST') {
				const body = await readJsonBody(req, true);
				const result = await handleCreateSession(req, res, body);
				sendJson(res, result);
				return;
			}

			const reports = path.match(/^\/api\/tournament-sessions\/([^/]+)\/reports$/);
			if (reports && (req.method === 'POST' || req.method === 'GET')) {
				const code = decodePathSegment(reports[1]);
				const result = await handleReports(
					code,
					req.method === 'POST' ? await readJsonBody(req) : undefined
				);
				res.statusCode = result.status;
				sendJson(res, result.data);
				return;
			}

			// GET /api/tournament-sessions/:code
			const getMatch = path.match(/^\/api\/tournament-sessions\/([^/]+)$/);
			if (getMatch && req.method === 'GET') {
				const result = await handleGetSession(
					decodePathSegment(getMatch[1]),
					url.searchParams.get('compactByes') === '1'
				);
				if (!result) {
					res.statusCode = 404;
					sendJson(res, { error: 'Session not found' });
				} else {
					sendJson(res, result);
				}
				return;
			}

			// PUT /api/tournament-sessions/:id/snapshot
			const updateMatch = path.match(/^\/api\/tournament-sessions\/([^/]+)\/snapshot$/);
			if (updateMatch && req.method === 'PUT') {
				const token = extractSessionToken(req);
				const body = await readJsonBody(req, true);
				const result = await handleUpdateSession(
					decodePathSegment(updateMatch[1]),
					token,
					body,
					getClientIp(req),
					req.headers['x-compact-byes'] === '1'
				);
				res.statusCode = result.status;
				sendJson(res, result.error ? { error: result.error } : result.data);
				return;
			}

			// 404
			res.statusCode = 404;
			sendJson(res, { error: 'Not Found' });
		} catch (error: unknown) {
			handleError(req, res, error);
		}
	});
};

async function readJsonBody(req: IncomingMessage, allowGzip = false): Promise<unknown> {
	const encoding = req.headers['content-encoding']?.trim().toLowerCase() || 'identity';
	if (encoding !== 'identity' && (encoding !== 'gzip' || !allowGzip)) {
		req.resume();
		throw new HttpError(415, 'Unsupported content encoding');
	}
	const limit = getBodyLimit();
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		let settled = false;

		const onData = (chunk: Buffer | string) => {
			if (settled) return;
			const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
			size += buf.length;
			if (size > limit) {
				settled = true;
				chunks.length = 0;
				req.removeListener('data', onData);
				req.resume();
				reject(new HttpError(413, 'Payload too large'));
				return;
			}
			chunks.push(buf);
		};

		req.on('data', onData);

		req.on('end', async () => {
			if (settled) return;
			settled = true;
			let buffer: Buffer = Buffer.concat(chunks);
			if (encoding === 'gzip') {
				try {
					buffer = await decompressGzip(buffer, { maxOutputLength: MAX_DECOMPRESSED_BODY_BYTES });
				} catch (error) {
					const tooLarge = (error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE';
					reject(
						new HttpError(
							tooLarge ? 413 : 400,
							tooLarge ? 'Payload too large' : 'Invalid gzip request body'
						)
					);
					return;
				}
			}
			try {
				const raw = buffer.toString('utf8');
				resolve(raw ? JSON.parse(raw) : {});
			} catch {
				reject(new HttpError(400, 'Invalid JSON'));
			}
		});

		req.on('error', (err) => {
			if (settled) return;
			settled = true;
			reject(err);
		});

		req.on('aborted', () => {
			if (settled) return;
			settled = true;
			reject(new HttpError(400, 'Request aborted'));
		});
	});
}

function sendJson(res: ServerResponse, data: unknown) {
	if (!res.writableEnded) {
		setSecurityHeaders(res);
		res.setHeader('Content-Type', 'application/json');
		res.end(JSON.stringify(data));
	}
}

export const server = createServer(requestHandler);
server.keepAliveTimeout = parsePositiveInt(process.env.SERVER_KEEP_ALIVE_TIMEOUT_MS, 5_000);
server.headersTimeout = parsePositiveInt(process.env.SERVER_HEADERS_TIMEOUT_MS, 15_000);
server.requestTimeout = parsePositiveInt(process.env.SERVER_REQUEST_TIMEOUT_MS, 30_000);

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
	if (shuttingDown) return;
	shuttingDown = true;
	console.log(`Received ${signal}, shutting down gracefully...`);

	const forceExitTimer = setTimeout(() => {
		console.error('Forced shutdown after timeout.');
		process.exit(1);
	}, 10_000);
	forceExitTimer.unref();

	stopRateLimiter();
	await new Promise<void>((resolve) => {
		server.close(() => resolve());
	});
	await closeSessionStore();
	clearTimeout(forceExitTimer);
	process.exit(0);
}

if (process.env.NODE_ENV !== 'test') {
	// Initialize store on startup so active storage backend is logged and misconfiguration fails fast.
	getSessionStore();
	process.once('SIGTERM', () => void shutdown('SIGTERM'));
	process.once('SIGINT', () => void shutdown('SIGINT'));

	server.listen(PORT, () => {
		console.log(`Airtight TS Backend running on http://localhost:${PORT}`);
	});
}
