import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import type { StoredTournamentSnapshot, TournamentSession } from '../types/tournament.ts';
import { getPgConfigFromEnv, getStoreMode, parsePositiveInt } from '../utils/pgConfig.ts';

const { Pool } = pg;

const DEFAULT_TTL_DAYS = 90;
const DEFAULT_PRUNE_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const MAX_SHARE_CODE_COLLISION_RETRIES = 5;

export class ShareCodeCollisionError extends Error {
	constructor(shareCode: string) {
		super(`Share code collision for ${shareCode}`);
		this.name = 'ShareCodeCollisionError';
	}
}

export interface SessionStore {
	readonly kind: 'postgres' | 'file';
	replaceSession(previous: TournamentSession, next: TournamentSession): Promise<boolean>;
	saveSession(session: TournamentSession): Promise<void>;
	getSession(id: string): Promise<TournamentSession | null>;
	getSessionByShareCode(code: string): Promise<TournamentSession | null>;
	listSessions(): Promise<TournamentSession[]>;
	pruneExpiredSessions(): Promise<number>;
	healthCheck(): Promise<boolean>;
	close(): Promise<void>;
}

// --- Utils ---
export function generateCode(): string {
	return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function generateToken(): string {
	return crypto.randomBytes(16).toString('hex');
}

function normalizeShareCode(code: string): string {
	return code.trim().toUpperCase();
}

function getSessionTtlMs(): number {
	const days = parsePositiveInt(process.env.SESSION_TTL_DAYS, DEFAULT_TTL_DAYS);
	return days * 24 * 60 * 60 * 1000;
}

function computeExpiresAt(baseIso: string): string {
	const baseMs = Date.parse(baseIso);
	const anchor = Number.isFinite(baseMs) ? baseMs : Date.now();
	return new Date(anchor + getSessionTtlMs()).toISOString();
}

function isExpired(session: Pick<TournamentSession, 'expiresAt'>, nowMs = Date.now()): boolean {
	if (!session.expiresAt) return false;
	const expiresMs = Date.parse(session.expiresAt);
	return Number.isFinite(expiresMs) && expiresMs <= nowMs;
}

function toIsoString(value: unknown): string {
	if (value instanceof Date) return value.toISOString();
	if (typeof value === 'string') return value;
	return new Date().toISOString();
}

function toOptionalIsoString(value: unknown): string | undefined {
	if (value == null) return undefined;
	if (value instanceof Date) return value.toISOString();
	if (typeof value === 'string') return value;
	return undefined;
}

// --- Postgres Implementation ---
export class PostgresStore implements SessionStore {
	readonly kind = 'postgres' as const;
	private pool: pg.Pool;

	constructor(config: pg.PoolConfig) {
		this.pool = new Pool(config);
		this.pool.on('error', (err) => {
			console.error('[PostgresStore] Unexpected idle pool error:', err);
		});
	}

	private rowToSession(row: Record<string, any>): TournamentSession {
		return {
			id: row.id,
			shareCode: row.share_code,
			editToken: row.edit_token,
			snapshot: row.snapshot,
			createdAt: toIsoString(row.created_at),
			updatedAt: toIsoString(row.updated_at),
			version: Number(row.version ?? 1),
			expiresAt: toOptionalIsoString(row.expires_at),
			lastIp: row.last_ip ?? undefined
		};
	}

	async saveSession(session: TournamentSession): Promise<void> {
		const shareCode = normalizeShareCode(session.shareCode);
		const version = session.version ?? 1;
		const expiresAt = session.expiresAt ?? computeExpiresAt(session.updatedAt);

		const query = `
			INSERT INTO tournament_sessions (id, share_code, edit_token, snapshot, created_at, updated_at, last_ip, version, expires_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
			ON CONFLICT (id) DO UPDATE SET
				snapshot = EXCLUDED.snapshot,
				updated_at = EXCLUDED.updated_at,
				last_ip = EXCLUDED.last_ip,
				expires_at = EXCLUDED.expires_at;
		`;
		try {
			await this.pool.query(query, [
				session.id,
				shareCode,
				session.editToken,
				JSON.stringify(session.snapshot),
				session.createdAt,
				session.updatedAt,
				session.lastIp ?? null,
				version,
				expiresAt
			]);
			session.shareCode = shareCode;
			session.version = version;
			session.expiresAt = expiresAt;
		} catch (err: any) {
			if (err?.code === '23505' && String(err?.constraint || err?.message || '').includes('share_code')) {
				throw new ShareCodeCollisionError(shareCode);
			}
			throw err;
		}
	}

	async replaceSession(previous: TournamentSession, next: TournamentSession): Promise<boolean> {
		const prevVersion = previous.version ?? 1;
		const nextExpiresAt = computeExpiresAt(next.updatedAt);
		const result = await this.pool.query(
			`UPDATE tournament_sessions
			 SET snapshot = $1,
			     updated_at = $2,
			     last_ip = $3,
			     version = version + 1,
			     expires_at = $4
			 WHERE id = $5
			   AND version = $6
			   AND (expires_at IS NULL OR expires_at > NOW())
			 RETURNING version, expires_at`,
			[
				JSON.stringify(next.snapshot),
				next.updatedAt,
				next.lastIp ?? null,
				nextExpiresAt,
				next.id,
				prevVersion
			]
		);
		if (result.rowCount !== 1) return false;
		next.version = Number(result.rows[0].version ?? prevVersion + 1);
		next.expiresAt = toIsoString(result.rows[0].expires_at);
		return true;
	}

	async getSession(id: string): Promise<TournamentSession | null> {
		const res = await this.pool.query(
			`SELECT * FROM tournament_sessions
			 WHERE id = $1
			   AND (expires_at IS NULL OR expires_at > NOW())`,
			[id]
		);
		if (res.rows.length === 0) return null;
		return this.rowToSession(res.rows[0]);
	}

	async getSessionByShareCode(code: string): Promise<TournamentSession | null> {
		const normalizedCode = normalizeShareCode(code);
		if (!normalizedCode) return null;
		const res = await this.pool.query(
			`SELECT * FROM tournament_sessions
			 WHERE share_code = $1
			   AND (expires_at IS NULL OR expires_at > NOW())`,
			[normalizedCode]
		);
		if (res.rows.length === 0) return null;
		return this.rowToSession(res.rows[0]);
	}

	async listSessions(): Promise<TournamentSession[]> {
		const res = await this.pool.query(
			`SELECT * FROM tournament_sessions
			 WHERE expires_at IS NULL OR expires_at > NOW()
			 ORDER BY updated_at DESC`
		);
		return res.rows.map((row) => this.rowToSession(row));
	}

	async pruneExpiredSessions(): Promise<number> {
		const res = await this.pool.query(
			'DELETE FROM tournament_sessions WHERE expires_at IS NOT NULL AND expires_at <= NOW()'
		);
		return res.rowCount ?? 0;
	}

	async healthCheck(): Promise<boolean> {
		try {
			await this.pool.query({ text: 'SELECT 1', query_timeout: 2_000 } as pg.QueryConfig);
			return true;
		} catch (err) {
			console.error('[PostgresStore] Health check failed:', err);
			return false;
		}
	}

	async close(): Promise<void> {
		await this.pool.end();
	}
}

// --- File Implementation ---
export class FileStore implements SessionStore {
	readonly kind = 'file' as const;
	private path: string;
	private data: Record<string, TournamentSession> = {};

	constructor(path?: string) {
		this.path = path || join(process.cwd(), 'backend', 'data', 'sessions.json');
		this.load();
	}

	private load() {
		if (!existsSync(this.path)) return;

		const content = readFileSync(this.path, 'utf8').trim();
		if (!content) {
			this.data = {};
			return;
		}

		let parsed: unknown;
		try {
			parsed = JSON.parse(content);
		} catch (err) {
			const backupPath = `${this.path}.corrupt.${Date.now()}`;
			renameSync(this.path, backupPath);
			const message = `[FileStore] Corrupt sessions file moved to ${backupPath}`;
			console.error(message, err);
			throw new Error(message, { cause: err });
		}

		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			const backupPath = `${this.path}.corrupt.${Date.now()}`;
			renameSync(this.path, backupPath);
			const message = `[FileStore] Invalid sessions file structure moved to ${backupPath}`;
			console.error(message);
			throw new Error(message);
		}

		this.data = parsed as Record<string, TournamentSession>;
	}

	private save() {
		const dir = dirname(this.path);
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
		const tmpPath = join(
			dir,
			`.sessions.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
		);
		try {
			writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), {
				encoding: 'utf8',
				mode: 0o600
			});
			renameSync(tmpPath, this.path);
		} catch (err) {
			try {
				unlinkSync(tmpPath);
			} catch {
				// Best-effort temp file cleanup.
			}
			throw err;
		}
	}

	private hasShareCodeCollision(shareCode: string, excludeId: string): boolean {
		const normalized = normalizeShareCode(shareCode);
		return Object.values(this.data).some(
			(existing) =>
				existing.id !== excludeId &&
				!isExpired(existing) &&
				normalizeShareCode(existing.shareCode) === normalized
		);
	}

	async saveSession(session: TournamentSession): Promise<void> {
		const shareCode = normalizeShareCode(session.shareCode);
		if (this.hasShareCodeCollision(shareCode, session.id)) {
			throw new ShareCodeCollisionError(shareCode);
		}

		const previous = this.data[session.id];
		const stored: TournamentSession = {
			...session,
			shareCode,
			version: session.version ?? 1,
			expiresAt: session.expiresAt ?? computeExpiresAt(session.updatedAt)
		};
		this.data[session.id] = stored;
		try {
			this.save();
		} catch (error) {
			if (previous) {
				this.data[session.id] = previous;
			} else {
				delete this.data[session.id];
			}
			throw error;
		}
		session.shareCode = stored.shareCode;
		session.version = stored.version;
		session.expiresAt = stored.expiresAt;
	}

	async replaceSession(previous: TournamentSession, next: TournamentSession): Promise<boolean> {
		const current = this.data[next.id];
		if (!current || isExpired(current)) return false;
		if ((current.version ?? 1) !== (previous.version ?? 1)) return false;

		const shareCode = normalizeShareCode(next.shareCode);
		if (this.hasShareCodeCollision(shareCode, next.id)) {
			throw new ShareCodeCollisionError(shareCode);
		}

		const nextVersion = (current.version ?? 1) + 1;
		const nextExpiresAt = computeExpiresAt(next.updatedAt);
		const stored: TournamentSession = {
			...next,
			shareCode,
			version: nextVersion,
			expiresAt: nextExpiresAt
		};

		this.data[next.id] = stored;
		try {
			this.save();
		} catch (error) {
			this.data[next.id] = current;
			throw error;
		}
		next.shareCode = stored.shareCode;
		next.version = nextVersion;
		next.expiresAt = nextExpiresAt;
		return true;
	}

	async getSession(id: string): Promise<TournamentSession | null> {
		const session = this.data[id];
		if (!session || isExpired(session)) return null;
		return session;
	}

	async getSessionByShareCode(code: string): Promise<TournamentSession | null> {
		const normalizedCode = normalizeShareCode(code);
		if (!normalizedCode) return null;
		return (
			Object.values(this.data).find(
				(s) => !isExpired(s) && normalizeShareCode(s.shareCode) === normalizedCode
			) || null
		);
	}

	async listSessions(): Promise<TournamentSession[]> {
		const nowMs = Date.now();
		return Object.values(this.data)
			.filter((s) => !isExpired(s, nowMs))
			.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
	}

	async pruneExpiredSessions(): Promise<number> {
		const nowMs = Date.now();
		let removed = 0;
		for (const [id, session] of Object.entries(this.data)) {
			if (isExpired(session, nowMs)) {
				delete this.data[id];
				removed++;
			}
		}
		if (removed > 0) {
			this.save();
		}
		return removed;
	}

	async healthCheck(): Promise<boolean> {
		return true;
	}

	async close(): Promise<void> {
		// Nothing persistent to close for FileStore.
	}
}

// --- Factory & Lifecycle ---
let defaultStore: SessionStore | null = null;
let pruneTimer: ReturnType<typeof setInterval> | null = null;

function startPruneTimer(store: SessionStore): void {
	if (pruneTimer) return;
	const intervalMs = parsePositiveInt(
		process.env.SESSION_PRUNE_INTERVAL_MS,
		DEFAULT_PRUNE_INTERVAL_MS
	);
	pruneTimer = setInterval(() => {
		store.pruneExpiredSessions().catch((err) => {
			console.error('[SessionStore] Periodic TTL pruning failed:', err);
		});
	}, intervalMs);
	pruneTimer.unref();
}

export function getSessionStore(): SessionStore {
	if (defaultStore) return defaultStore;

	const storeMode = getStoreMode();
	const pgConfig = storeMode === 'file' ? null : getPgConfigFromEnv(storeMode === 'postgres');
	const storePath = process.env.STORE_PATH;

	if (pgConfig) {
		defaultStore = new PostgresStore(pgConfig);
		console.log(`[SessionStore] Active storage backend: PostgresStore (mode=${storeMode})`);
	} else if (storeMode === 'postgres') {
		throw new Error('SESSION_STORE=postgres requires DATABASE_URL or PGHOST');
	} else {
		const fileStore = new FileStore(storePath);
		defaultStore = fileStore;
		console.log(
			`[SessionStore] Active storage backend: FileStore (mode=${storeMode}, path=${storePath || 'backend/data/sessions.json'})`
		);
	}

	startPruneTimer(defaultStore);
	return defaultStore;
}

export async function closeSessionStore(): Promise<void> {
	if (pruneTimer) {
		clearInterval(pruneTimer);
		pruneTimer = null;
	}
	if (defaultStore) {
		const store = defaultStore;
		defaultStore = null;
		await store.close();
	}
}

export function createNewSession(
	snapshot: StoredTournamentSnapshot,
	codeGenerator: () => string = generateCode
): TournamentSession {
	const now = new Date().toISOString();
	return {
		id: `session_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
		shareCode: normalizeShareCode(codeGenerator()),
		editToken: generateToken(),
		snapshot,
		createdAt: now,
		updatedAt: now,
		version: 1,
		expiresAt: computeExpiresAt(now)
	};
}

export async function createSessionWithRetry(
	store: SessionStore,
	snapshot: StoredTournamentSnapshot,
	lastIp?: string,
	codeGenerator: () => string = generateCode
): Promise<TournamentSession> {
	for (let attempt = 0; attempt < MAX_SHARE_CODE_COLLISION_RETRIES; attempt++) {
		const session = createNewSession(snapshot, codeGenerator);
		if (lastIp !== undefined) {
			session.lastIp = lastIp;
		}
		try {
			await store.saveSession(session);
			return session;
		} catch (err) {
			if (
				err instanceof ShareCodeCollisionError &&
				attempt < MAX_SHARE_CODE_COLLISION_RETRIES - 1
			) {
				continue;
			}
			throw err;
		}
	}
	throw new Error('Failed to generate unique share code');
}
