import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { EventEmitter } from 'node:events';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { request as httpRequest } from 'node:http';

let server: Server;
let tempDir: string;
const PORT = 8990;
const BASE_URL = `http://localhost:${PORT}`;

beforeAll(async () => {
	tempDir = await mkdtemp(join(tmpdir(), 'padel-api-test-ts-'));
	const storePath = join(tempDir, 'sessions.json');

	// Inherited PGHOST must not disable file storage unless postgres is explicit.
	process.env.PGHOST = 'vad_hander_db';
	process.env.PGUSER = '';
	process.env.DATABASE_URL = '';
	process.env.SESSION_STORE = '';
	process.env.STORE_PATH = storePath;
	process.env.NODE_ENV = 'test';

	const mod = await import('./index.ts');
	server = mod.server;

	return new Promise((resolve) => {
		server.listen(PORT, resolve);
	});
});

afterAll(async () => {
	const { stopRateLimiter } = await import('./middleware/rateLimiter.ts');
	const { closeSessionStore } = await import('./services/sessionStore.ts');
	stopRateLimiter();
	await closeSessionStore();
	if (tempDir) await rm(tempDir, { recursive: true, force: true });
	return new Promise((resolve) => {
		server.close(resolve);
	});
});

describe('API Integration (TS)', () => {
	it('GET /api/health should return 200', async () => {
		const res = await fetch(`${BASE_URL}/api/health`);
		expect(res.status).toBe(200);
		const data = await res.json();
		expect(data.status).toBe('ok');
	});

	it('POST /api/tournament-sessions should create a session', async () => {
		const snapshot = {
			format: 'americano',
			players: [{ id: '1', name: 'Player 1' }]
		};

		const res = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(snapshot)
		});

		const data = await res.json();
		expect(res.status).toBe(201);
		expect(data.shareCode).toBeDefined();
		expect(data.shareCode).toMatch(/^[0-9A-F]{8}$/);
		expect(data.editToken).toBeDefined();
		expect(data.snapshot.format).toBe('americano');
	});

	it('POST /api/tournament-sessions accepts v2 frontend snapshots', async () => {
		const snapshot = {
			snapshotSchemaVersion: 2,
			exportedAt: new Date().toISOString(),
			metadata: {
				name: 'Live session',
				format: 'americano',
				playerCount: 1,
				currentRound: 0,
				status: 'draft'
			},
			state: {
				format: 'americano',
				players: [{ id: '1', name: 'Player 1' }]
			}
		};

		const res = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ snapshot })
		});

		const data = await res.json();
		expect(res.status).toBe(201);
		expect(data.snapshot.snapshotSchemaVersion).toBe(2);
		expect(data.snapshot.state.format).toBe('americano');
	});

	it('POST /api/tournament-sessions rejects unknown formats', async () => {
		const res = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'Test', players: [] })
		});

		const data = await res.json();
		expect(res.status).toBe(400);
		expect(data.error).toBe('Invalid tournament snapshot');
	});

	it('GET /api/tournament-sessions/:code should return public session', async () => {
		// Create one first
		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'mexicano', players: [] })
		});
		const created = await createRes.json();

		const res = await fetch(
			`${BASE_URL}/api/tournament-sessions/${created.shareCode.toLowerCase()}`
		);
		const data = await res.json();

		expect(res.status).toBe(200);
		expect(data.shareCode).toBe(created.shareCode);
		expect(data.editToken).toBeUndefined(); // Security: hidden
	});

	it('PUT /api/tournament-sessions/:id/snapshot should update session', async () => {
		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'americano', players: [] })
		});
		const created = await createRes.json();

		const updateRes = await fetch(`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`, {
			method: 'PUT',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${created.editToken}`
			},
			body: JSON.stringify({ format: 'division', players: [] })
		});

		const updated = await updateRes.json();
		expect(updateRes.status).toBe(200);
		expect(updated.snapshot.format).toBe('division');
	});

	it('PUT /api/tournament-sessions/:id/snapshot accepts X-Session-Token and v2 snapshots', async () => {
		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'americano', players: [] })
		});
		const created = await createRes.json();

		const snapshot = {
			snapshotSchemaVersion: 2,
			exportedAt: new Date().toISOString(),
			metadata: {
				name: 'Division live',
				format: 'division',
				playerCount: 0,
				currentRound: 0,
				status: 'draft'
			},
			state: {
				format: 'division',
				players: []
			}
		};

		const updateRes = await fetch(`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`, {
			method: 'PUT',
			headers: {
				'Content-Type': 'application/json',
				'X-Session-Token': created.editToken
			},
			body: JSON.stringify({ snapshot })
		});

		const updated = await updateRes.json();
		expect(updateRes.status).toBe(200);
		expect(updated.snapshot.state.format).toBe('division');
	});
});

it('keeps nested ratings out of stored, updated and previously saved public sessions', async () => {
	const { createNewSession, getSessionStore } = await import('./services/sessionStore.ts');
	const player = { id: 'p1', name: 'Ada', skill: 9 };
	const snapshot = {
		format: 'americano' as const,
		players: [player],
		allRounds: [{ byes: [player], matches: [{ team1: [player] }] }]
	};
	const endpoint = BASE_URL + '/api/tournament-sessions';
	const created = await fetch(endpoint, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(snapshot)
	});
	expect(created.status).toBe(201);
	const host = await created.json();
	const store = getSessionStore();
	expect(JSON.stringify((await store.getSession(host.id))!.snapshot)).not.toContain('"skill":');
	const update = await fetch(endpoint + '/' + host.id + '/snapshot', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json', 'X-Session-Token': host.editToken },
		body: JSON.stringify({ snapshot })
	});
	expect(update.status).toBe(200);
	expect(await update.text()).not.toContain('"skill":');
	const legacy = createNewSession(snapshot);
	await store.saveSession(legacy);
	const response = await fetch(endpoint + '/' + legacy.shareCode);
	expect(response.status).toBe(200);
	const publicData = await response.json();
	expect(JSON.stringify(publicData.snapshot)).not.toContain('"skill":');
	expect(publicData.snapshot.allRounds[0].byes[0].name).toBe('Ada');
});

it('scopes concurrent player reports to open matches and preserves organizer corrections', async () => {
	const { currentReportingMatches } =
		await import('../../src/lib/tournament/scoring/playerReports.ts');
	const players = Array.from({ length: 9 }, (_, i) => ({ id: String(i), name: 'Player ' + i }));
	const matches = [0, 4].map((i) => ({
		court: i / 4 + 1,
		team1: players.slice(i, i + 2),
		team2: players.slice(i + 2, i + 4)
	}));
	const round = { number: 1, completed: false, matches, byes: [players[8]] };
	const state = { format: 'americano', players, isLocked: true, schedule: [round] };
	const session = await (
		await fetch(BASE_URL + '/api/tournament-sessions', {
			method: 'POST',
			body: JSON.stringify(state)
		})
	).json();
	const url = BASE_URL + '/api/tournament-sessions/' + session.shareCode + '/reports';
	const send = (body: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(body) });
	const read = async () => (await fetch(url)).json();
	const sync = () =>
		fetch(BASE_URL + '/api/tournament-sessions/' + session.id + '/snapshot', {
			method: 'PUT',
			headers: { 'X-Session-Token': session.editToken },
			body: JSON.stringify(state)
		});
	const [one, two] = currentReportingMatches(state);
	const first = { key: one.key, playerId: '0', score1: 16, score2: 8 };
	const second = { ...first, key: two.key, playerId: '7' };
	expect((await send({ ...first, playerId: '8' })).status).toBe(403);
	expect((await send({ ...first, playerId: '4' })).status).toBe(403);
	expect((await send({ ...first, score2: 7 })).status).toBe(422);
	const responses = await Promise.all([send(first), send(second), sync()]);
	expect(responses.map((r) => r.status)).toEqual([201, 201, 200]);
	expect(await read()).toHaveLength(2);
	expect((await send({ ...first, playerId: '3' })).status).toBe(200);
	expect((await send({ ...first, score1: 8, score2: 16 })).status).toBe(409);
	Object.assign(matches[0], { score1: 12, score2: 12 });
	expect((await sync()).status).toBe(200);
	expect(await read()).toEqual([second]);
	expect((await send(first)).status).toBe(409);
	round.completed = true;
	await sync();
	expect(await read()).toEqual([]);
	expect((await send(second)).status).toBe(409);
});

describe('Security, Reliability, and Contract Regressions', () => {
	const savedEnv: Record<string, string | undefined> = {};

	function setEnv(overrides: Record<string, string | undefined>) {
		for (const [k, v] of Object.entries(overrides)) {
			if (!(k in savedEnv)) savedEnv[k] = process.env[k];
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
	}

	afterEach(async () => {
		for (const [k, v] of Object.entries(savedEnv)) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
		for (const k of Object.keys(savedEnv)) delete savedEnv[k];
		const { resetRateLimiter } = await import('./middleware/rateLimiter.ts');
		resetRateLimiter();
	});

	it('omits lastIp from POST, GET, and PUT responses and sets security headers', async () => {
		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'americano', players: [{ id: 1, name: 'Åsa' }] })
		});
		expect(createRes.status).toBe(201);
		expect(createRes.headers.get('cache-control')).toBe('no-store');
		expect(createRes.headers.get('x-content-type-options')).toBe('nosniff');
		const created = await createRes.json();
		expect(created.lastIp).toBeUndefined();

		const getRes = await fetch(`${BASE_URL}/api/tournament-sessions/${created.shareCode}`);
		expect(getRes.status).toBe(200);
		expect(getRes.headers.get('cache-control')).toBe('no-store');
		expect(getRes.headers.get('x-content-type-options')).toBe('nosniff');
		const fetched = await getRes.json();
		expect(fetched.lastIp).toBeUndefined();

		const putRes = await fetch(`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`, {
			method: 'PUT',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `bearer ${created.editToken}`
			},
			body: JSON.stringify({ format: 'americano', players: [{ id: 1, name: 'Åsa' }] })
		});
		expect(putRes.status).toBe(200);
		const updated = await putRes.json();
		expect(updated.lastIp).toBeUndefined();
	});

	it('rejects empty, invalid, and malformed Authorization tokens with 403 and returns 404 for missing sessions', async () => {
		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'americano', players: [] })
		});
		const created = await createRes.json();

		const emptyTokenRes = await fetch(
			`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`,
			{
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ format: 'americano', players: [] })
			}
		);
		expect(emptyTokenRes.status).toBe(403);

		const wrongTokenRes = await fetch(
			`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`,
			{
				method: 'PUT',
				headers: {
					'Content-Type': 'application/json',
					Authorization: 'Bearer wrong-token'
				},
				body: JSON.stringify({ format: 'americano', players: [] })
			}
		);
		expect(wrongTokenRes.status).toBe(403);

		const malformedAuthRes = await fetch(
			`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`,
			{
				method: 'PUT',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Basic ${created.editToken}`
				},
				body: JSON.stringify({ format: 'americano', players: [] })
			}
		);
		expect(malformedAuthRes.status).toBe(403);

		const missingSessionRes = await fetch(`${BASE_URL}/api/tournament-sessions/DOESNOTEXIST`);
		expect(missingSessionRes.status).toBe(404);

		const missingRouteRes = await fetch(`${BASE_URL}/api/nope`);
		expect(missingRouteRes.status).toBe(404);
	});

	it('enforces CORS_ALLOWED_ORIGINS allowlist with Vary: Origin', async () => {
		setEnv({ CORS_ALLOWED_ORIGINS: 'https://padelcompanion.se, https://www.padelcompanion.se' });

		const allowedRes = await fetch(`${BASE_URL}/api/health`, {
			headers: { Origin: 'https://padelcompanion.se' }
		});
		expect(allowedRes.status).toBe(200);
		expect(allowedRes.headers.get('access-control-allow-origin')).toBe('https://padelcompanion.se');
		expect(allowedRes.headers.get('vary')).toBe('Origin');

		const deniedRes = await fetch(`${BASE_URL}/api/health`, {
			headers: { Origin: 'https://evil.example' }
		});
		expect(deniedRes.status).toBe(200);
		expect(deniedRes.headers.get('access-control-allow-origin')).toBeNull();
		expect(deniedRes.headers.get('vary')).toBe('Origin');
	});

	it('returns 413 on oversized body without buffering past BODY_LIMIT_BYTES', async () => {
		setEnv({ BODY_LIMIT_BYTES: '128' });
		const bigPayload = JSON.stringify({
			format: 'americano',
			players: [{ id: '1', name: 'A'.repeat(5000) }]
		});

		const res = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: bigPayload
		});
		expect(res.status).toBe(413);
		const data = await res.json();
		expect(data.error).toBe('Payload too large');
	});

	it('decodes multi-byte UTF-8 characters split across TCP chunks without corruption', async () => {
		const payload = JSON.stringify({
			format: 'americano',
			players: [{ id: '1', name: 'Åsa Ärlig Östen 🎾' }]
		});
		const rawBytes = Buffer.from(payload, 'utf8');
		// Find the multi-byte sequence for 'Å' (0xC3 0x85) and split right between its two bytes.
		const splitIndex = rawBytes.indexOf(0xc3) + 1;
		expect(splitIndex).toBeGreaterThan(0);

		const responseBody = await new Promise<{ status: number; body: any }>((resolve, reject) => {
			const req = httpRequest(
				`${BASE_URL}/api/tournament-sessions`,
				{
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						'Content-Length': String(rawBytes.length)
					}
				},
				(res) => {
					const chunks: Buffer[] = [];
					res.on('data', (c) => chunks.push(c));
					res.on('end', () => {
						resolve({
							status: res.statusCode ?? 0,
							body: JSON.parse(Buffer.concat(chunks).toString('utf8'))
						});
					});
				}
			);
			req.on('error', reject);
			req.write(rawBytes.subarray(0, splitIndex));
			setTimeout(() => {
				req.end(rawBytes.subarray(splitIndex));
			}, 10);
		});

		expect(responseBody.status).toBe(201);
		expect(responseBody.body.snapshot.players[0].name).toBe('Åsa Ärlig Östen 🎾');
	});

	it('rate-limits by pathname, handles NaN env fallbacks, sets Retry-After, and exempts /api/health', async () => {
		const { resetRateLimiter } = await import('./middleware/rateLimiter.ts');
		resetRateLimiter();
		setEnv({
			RATE_LIMIT_WINDOW_MS: 'not-a-number',
			RATE_LIMIT_CREATE_MAX: '2',
			RATE_LIMIT_READ_MAX: '3',
			RATE_LIMIT_WRITE_MAX: 'NaN'
		});

		const createBody = JSON.stringify({ format: 'americano', players: [] });
		const r1 = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: createBody
		});
		const s1 = await r1.json();
		expect(r1.status).toBe(201);

		const r2 = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: createBody
		});
		expect(r2.status).toBe(201);

		const r3 = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: createBody
		});
		expect(r3.status).toBe(429);
		expect(Number(r3.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);

		// Query string on live-read endpoint must still match pathname and use RATE_LIMIT_READ_MAX.
		for (let i = 0; i < 3; i++) {
			const g = await fetch(`${BASE_URL}/api/tournament-sessions/${s1.shareCode}?t=${i}`);
			expect(g.status).toBe(200);
		}
		const gBlocked = await fetch(`${BASE_URL}/api/tournament-sessions/${s1.shareCode}?t=99`);
		expect(gBlocked.status).toBe(429);

		// /api/health remains exempt from rate limiting.
		const healthRes = await fetch(`${BASE_URL}/api/health`);
		expect(healthRes.status).toBe(200);
	});

	it('gates proxy headers behind TRUST_PROXY=true and picks rightmost non-proxy XFF IP', async () => {
		const { getClientIp } = await import('./utils/clientIp.ts');
		const fakeReq = {
			headers: {
				'x-real-ip': '203.0.113.50',
				'x-forwarded-for': '198.51.100.1, 203.0.113.9'
			},
			socket: { remoteAddress: '127.0.0.1' }
		} as unknown as IncomingMessage;

		setEnv({ TRUST_PROXY: 'false' });
		expect(getClientIp(fakeReq)).toBe('127.0.0.1');

		setEnv({ TRUST_PROXY: 'true' });
		expect(getClientIp(fakeReq)).toBe('203.0.113.50');

		const xffOnlyReq = {
			headers: {
				'x-forwarded-for': '198.51.100.1, 203.0.113.9, 127.0.0.1'
			},
			socket: { remoteAddress: '::ffff:127.0.0.1' }
		} as unknown as IncomingMessage;
		expect(getClientIp(xffOnlyReq)).toBe('203.0.113.9');
	});

	it('enforces numeric player.id, score bounds <= 999, and allowPlayerReports: false', async () => {
		const { currentReportingMatches } =
			await import('../../src/lib/tournament/scoring/playerReports.ts');
		const players = [
			{ id: 10, name: 'Num 1' },
			{ id: 11, name: 'Num 2' },
			{ id: 12, name: 'Num 3' },
			{ id: 13, name: 'Num 4' }
		];
		const state = {
			format: 'americano',
			scoringMode: 'time',
			pointsPerMatch: 24,
			allowPlayerReports: true,
			isLocked: true,
			players,
			schedule: [
				{
					number: 1,
					completed: false,
					matches: [{ court: 1, team1: players.slice(0, 2), team2: players.slice(2, 4) }]
				}
			]
		};

		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(state)
		});
		expect(createRes.status).toBe(201);
		const created = await createRes.json();

		const [match] = currentReportingMatches(state as any);
		const reportUrl = `${BASE_URL}/api/tournament-sessions/${created.shareCode}/reports`;

		const overBound = await fetch(reportUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ key: match.key, playerId: '10', score1: 1000, score2: 5 })
		});
		expect(overBound.status).toBe(422);

		const negativeScore = await fetch(reportUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ key: match.key, playerId: '10', score1: -1, score2: 5 })
		});
		expect(negativeScore.status).toBe(422);

		const okReport = await fetch(reportUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ key: match.key, playerId: '10', score1: 14, score2: 10 })
		});
		expect(okReport.status).toBe(201);

		// Disable player reports via organizer update.
		const disabledRes = await fetch(`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`, {
			method: 'PUT',
			headers: {
				'Content-Type': 'application/json',
				'X-Session-Token': created.editToken
			},
			body: JSON.stringify({ ...state, allowPlayerReports: false })
		});
		expect(disabledRes.status).toBe(200);

		const blockedReport = await fetch(reportUrl, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ key: match.key, playerId: '11', score1: 12, score2: 12 })
		});
		expect(blockedReport.status).toBe(403);
		expect((await blockedReport.json()).error).toBe(
			'Player score reporting is disabled by the organizer.'
		);
	});

	it('FileStore writes atomically, backs up corrupt JSON, enforces shareCode uniqueness, retries collisions, and prunes TTL', async () => {
		const {
			FileStore,
			ShareCodeCollisionError,
			createNewSession,
			createSessionWithRetry
		} = await import('./services/sessionStore.ts');

		const dir = await mkdtemp(join(tmpdir(), 'padel-filestore-test-'));
		try {
			const filePath = join(dir, 'sessions.json');
			const store = new FileStore(filePath);

			// Collision detection and retry up to 5 attempts.
			const first = createNewSession({ format: 'americano', players: [] }, () => 'DUPCODE1');
			await store.saveSession(first);

			const duplicate = createNewSession({ format: 'americano', players: [] }, () => 'dupcode1');
			await expect(store.saveSession(duplicate)).rejects.toBeInstanceOf(ShareCodeCollisionError);

			let calls = 0;
			const retried = await createSessionWithRetry(
				store,
				{ format: 'americano', players: [] },
				undefined,
				() => (++calls < 3 ? 'DUPCODE1' : 'UNIQUE02')
			);
			expect(retried.shareCode).toBe('UNIQUE02');
			expect(calls).toBe(3);

			// Atomic write leaves no stray .tmp files.
			const filesAfterSave = await readdir(dir);
			expect(filesAfterSave.filter((name) => name.includes('.tmp'))).toHaveLength(0);
			expect(JSON.parse(await readFile(filePath, 'utf8'))[retried.id].shareCode).toBe('UNIQUE02');

			// CAS version increments and rejects stale version.
			const v1 = await store.getSession(retried.id);
			expect(v1?.version).toBe(1);
			const okCas = await store.replaceSession(v1!, {
				...v1!,
				updatedAt: new Date().toISOString()
			});
			expect(okCas).toBe(true);
			const staleCas = await store.replaceSession(v1!, {
				...v1!,
				updatedAt: new Date().toISOString()
			});
			expect(staleCas).toBe(false);

			// TTL hides and prunes expired sessions.
			const expired = createNewSession({ format: 'americano', players: [] }, () => 'EXPIRED1');
			expired.expiresAt = new Date(Date.now() - 10_000).toISOString();
			await store.saveSession(expired);
			expect(await store.getSession(expired.id)).toBeNull();
			expect(await store.pruneExpiredSessions()).toBe(1);

			// Corrupt JSON is moved to .corrupt.<ts> and throws instead of wiping.
			await writeFile(filePath, '{not-valid-json', 'utf8');
			expect(() => new FileStore(filePath)).toThrow(/Corrupt sessions file/);
			const filesAfterCorrupt = await readdir(dir);
			expect(filesAfterCorrupt.some((name) => name.startsWith('sessions.json.corrupt.'))).toBe(
				true
			);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it('masks 5xx internal error messages and handles malformed URLs safely', async () => {
		const { requestHandler } = await import('./index.ts');

		// Malformed Host header must not trigger 500 URL parse failure.
		const healthRes = await fetch(`${BASE_URL}/api/health`, {
			headers: { Host: 'bad host:abc' }
		});
		expect(healthRes.status).toBe(200);

		// Invalid JSON returns explicit 400 message.
		const badJsonRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: '{bad-json'
		});
		expect(badJsonRes.status).toBe(400);
		expect((await badJsonRes.json()).error).toBe('Invalid JSON');

		// Trigger an unexpected 500 inside requestHandler (non-Error / internal failure).
		const fakeReq = Object.assign(new EventEmitter(), {
			method: 'GET',
			url: '/api/health',
			headers: {},
			socket: { remoteAddress: '127.0.0.1' },
			destroyed: false
		}) as unknown as IncomingMessage;
		let body = '';
		const fakeRes = {
			statusCode: 200,
			writableEnded: false,
			setHeader: () => {},
			on: () => {},
			end: (chunk?: string) => {
				if (chunk) body += chunk;
			}
		} as unknown as ServerResponse;

		// Temporarily pass a broken URL with invalid % encoding.
		(fakeReq as any).url = '/api/tournament-sessions/%E0%A4%A';
		await requestHandler(fakeReq, fakeRes);
		expect(fakeRes.statusCode).toBe(400);
		expect(JSON.parse(body).error).toBe('Invalid URL encoding');

		// 5xx errors and non-Error primitives must never leak internal details.
		const { getSessionStore } = await import('./services/sessionStore.ts');
		const store = getSessionStore();
		const origGetByCode = store.getSessionByShareCode.bind(store);
		try {
			store.getSessionByShareCode = async () => {
				throw new Error('postgres://user:supersecret@db.internal:5432/prod');
			};
			const leakedRes = await fetch(`${BASE_URL}/api/tournament-sessions/ANYCODE1`);
			expect(leakedRes.status).toBe(500);
			expect((await leakedRes.json()).error).toBe('Internal Server Error');

			store.getSessionByShareCode = async () => {
				throw 'raw string error';
			};
			const primitiveRes = await fetch(`${BASE_URL}/api/tournament-sessions/ANYCODE1`);
			expect(primitiveRes.status).toBe(500);
			expect((await primitiveRes.json()).error).toBe('Internal Server Error');
		} finally {
			store.getSessionByShareCode = origGetByCode;
		}
	});

	it('returns 409 when CAS retries are exhausted after 8 attempts', async () => {
		const createRes = await fetch(`${BASE_URL}/api/tournament-sessions`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ format: 'americano', players: [] })
		});
		const created = await createRes.json();

		const { getSessionStore } = await import('./services/sessionStore.ts');
		const store = getSessionStore();
		const origReplace = store.replaceSession.bind(store);
		let attempts = 0;
		try {
			store.replaceSession = async () => {
				attempts++;
				return false;
			};
			const conflictRes = await fetch(
				`${BASE_URL}/api/tournament-sessions/${created.id}/snapshot`,
				{
					method: 'PUT',
					headers: {
						'Content-Type': 'application/json',
						'X-Session-Token': created.editToken
					},
					body: JSON.stringify({ format: 'americano', players: [] })
				}
			);
			expect(conflictRes.status).toBe(409);
			expect(attempts).toBe(8);
		} finally {
			store.replaceSession = origReplace;
		}
	});

	it('loadEnvFiles prioritizes .env.local over .env and strips surrounding quotes', async () => {
		const { loadEnvFiles } = await import('./loadEnv.ts');
		const dir = await mkdtemp(join(tmpdir(), 'padel-env-test-'));
		try {
			const envLocal = join(dir, '.env.local');
			const envBase = join(dir, '.env');
			await writeFile(envLocal, 'TEST_OVERRIDE="from-local"\nTEST_SINGLE=\'single$$val\'\n', 'utf8');
			await writeFile(envBase, 'TEST_OVERRIDE="from-base"\nTEST_BASE_ONLY="base-val"\n', 'utf8');

			setEnv({
				TEST_OVERRIDE: undefined,
				TEST_SINGLE: undefined,
				TEST_BASE_ONLY: undefined
			});
			loadEnvFiles([envLocal, envBase]);

			expect(process.env.TEST_OVERRIDE).toBe('from-local');
			expect(process.env.TEST_SINGLE).toBe('single$val');
			expect(process.env.TEST_BASE_ONLY).toBe('base-val');
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it('getPgConfigFromEnv works in auto mode with PGHOST+PGUSER+PGDATABASE and PGSSLMODE=require', async () => {
		const { getPgConfigFromEnv } = await import('./utils/pgConfig.ts');
		setEnv({
			DATABASE_URL: undefined,
			STORE_PATH: undefined,
			PGHOST: 'db.internal',
			PGUSER: 'padel',
			PGDATABASE: 'padel_db',
			PGPASSWORD: 'secret',
			PGSSLMODE: 'require'
		});

		const config = getPgConfigFromEnv(false);
		expect(config).not.toBeNull();
		expect(config?.host).toBe('db.internal');
		expect(config?.ssl).toEqual({ rejectUnauthorized: false });
	});
});
