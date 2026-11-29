import { readFileSync } from 'node:fs';
import type pg from 'pg';

export type StoreMode = 'auto' | 'file' | 'postgres';

/**
 * Parses a positive integer from an environment variable string, returning
 * the fallback if the value is missing, non-numeric, NaN, or <= 0.
 */
export function parsePositiveInt(raw: string | undefined, fallback: number): number {
	if (!raw) return fallback;
	const trimmed = raw.trim();
	if (!/^\d+$/.test(trimmed)) return fallback;
	const parsed = Number(trimmed);
	return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getStoreMode(): StoreMode {
	const value = (process.env.SESSION_STORE || process.env.STORE_DRIVER || 'auto')
		.trim()
		.toLowerCase();
	if (value === 'file' || value === 'postgres') return value;
	return 'auto';
}

function getPgSslConfig(): pg.PoolConfig['ssl'] {
	const mode = process.env.PGSSLMODE?.trim().toLowerCase();
	if (!mode || mode === 'disable' || mode === 'allow' || mode === 'prefer') {
		return undefined;
	}

	const caPath = process.env.PGSSLROOTCERT?.trim();
	const ca = caPath ? readFileSync(caPath, 'utf8') : undefined;

	if (mode === 'verify-ca' || mode === 'verify-full') {
		return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: true };
	}

	if (mode === 'require') {
		// In libpq, sslmode=require encrypts the connection without verifying a CA unless a root cert is supplied.
		return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
	}

	return undefined;
}

function withPgDefaults(base: pg.PoolConfig): pg.PoolConfig {
	const ssl = getPgSslConfig();
	return {
		...base,
		...(ssl ? { ssl } : {}),
		max: parsePositiveInt(process.env.PG_POOL_MAX, 10),
		connectionTimeoutMillis: parsePositiveInt(process.env.PG_CONNECT_TIMEOUT_MS, 5_000),
		query_timeout: parsePositiveInt(process.env.PG_QUERY_TIMEOUT_MS, 10_000),
		idleTimeoutMillis: parsePositiveInt(process.env.PG_IDLE_TIMEOUT_MS, 30_000)
	};
}

/**
 * Builds PostgreSQL pool/client config from environment variables.
 * In auto mode, requires explicit PGUSER + PGDATABASE (unless DATABASE_URL is set)
 * and yields to an explicit STORE_PATH override so test/file setups are not hijacked.
 */
export function getPgConfigFromEnv(allowPgVars = true): pg.PoolConfig | null {
	const databaseUrl = process.env.DATABASE_URL?.trim();
	if (databaseUrl) {
		return withPgDefaults({ connectionString: databaseUrl });
	}

	const host = process.env.PGHOST?.trim();
	if (!host) return null;

	const user = process.env.PGUSER?.trim();
	const database = process.env.PGDATABASE?.trim();
	if (!allowPgVars && (!user || !database || Boolean(process.env.STORE_PATH?.trim()))) {
		return null;
	}

	return withPgDefaults({
		host,
		user: user || undefined,
		password: process.env.PGPASSWORD || undefined,
		database: database || undefined,
		port: parsePositiveInt(process.env.PGPORT, 5432)
	});
}
