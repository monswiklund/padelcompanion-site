import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';

function isTrustProxyEnabled(): boolean {
	return process.env.TRUST_PROXY?.trim().toLowerCase() === 'true';
}

function getTrustedProxies(): Set<string> {
	const raw = process.env.TRUSTED_PROXIES;
	if (!raw) return new Set();
	return new Set(
		raw
			.split(',')
			.map((entry) => normalizeIp(entry))
			.filter(Boolean)
	);
}

function normalizeIp(value: string): string {
	const trimmed = value.trim();
	// Strip IPv4-mapped IPv6 prefix so loopback comparisons match consistently.
	return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

function firstValidIp(value: string | string[] | undefined): string | null {
	const raw = Array.isArray(value) ? value[0] : value;
	if (typeof raw !== 'string') return null;
	const candidate = raw.trim();
	return candidate && isIP(candidate) !== 0 ? candidate : null;
}

/**
 * Resolves the client IP address for rate limiting and audit metadata.
 * Proxy headers are only trusted when TRUST_PROXY=true.
 */
export function getClientIp(req: IncomingMessage): string {
	const socketIp = req.socket?.remoteAddress || 'unknown';
	if (!isTrustProxyEnabled()) {
		return socketIp;
	}

	const realIp = firstValidIp(req.headers['x-real-ip']);
	if (realIp) {
		return realIp;
	}

	const forwardedFor = req.headers['x-forwarded-for'];
	const rawForwarded = Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor;
	if (typeof rawForwarded === 'string' && rawForwarded.trim()) {
		const entries = rawForwarded
			.split(',')
			.map((part) => part.trim())
			.filter((part) => part.length > 0 && isIP(part) !== 0);

		if (entries.length > 0) {
			const trustedProxies = getTrustedProxies();
			const normalizedSocketIp = normalizeIp(socketIp);
			for (let i = entries.length - 1; i >= 0; i--) {
				const normalized = normalizeIp(entries[i]);
				if (normalized !== normalizedSocketIp && !trustedProxies.has(normalized)) {
					return entries[i];
				}
			}
			return entries[entries.length - 1];
		}
	}

	return socketIp;
}
