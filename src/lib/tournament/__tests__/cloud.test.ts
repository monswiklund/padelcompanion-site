import { afterEach, describe, expect, it, vi } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { CloudService } from '../sync/cloud';
import { state, type TournamentState } from '../core/state';
import { generateAmericanoSchedule } from '../scoring/americanoCore';

const session = { id: 'id', shareCode: 'CODE', editToken: 'test-token', updatedAt: '2026-12-03' };

function largeState(): TournamentState {
	const players = Array.from({ length: 32 }, (_, i) => ({
		id: randomUUID(),
		name: `Spelare ${i + 1} Åkerström 🎾`
	}));
	const allRounds = generateAmericanoSchedule({ players, courts: 2 });
	return {
		...structuredClone(state),
		players,
		courts: 2,
		isLocked: true,
		bracket: null,
		schedule: [allRounds[0]],
		allRounds,
		leaderboard: players
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('snapshot request compression', () => {
	it('keeps the public in-memory snapshot in its original form', () => {
		const setup = largeState();
		const snapshot = CloudService.createSnapshot(setup);
		expect(snapshot.state.allRounds).toEqual(setup.allRounds);
		expect(snapshot.state.derivedRoundByes).toBeUndefined();
	});

	it('keeps small snapshots and score reports as JSON', async () => {
		const compression = vi.fn();
		vi.stubGlobal('CompressionStream', compression);
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
			Response.json(session)
		);
		vi.stubGlobal('fetch', fetch);
		await CloudService.createSession(structuredClone(state));
		await CloudService.reportScore('CODE', {
			key: 'x'.repeat(70_000),
			playerId: 'p',
			score1: 12,
			score2: 12
		});
		for (const [, init] of fetch.mock.calls) {
			expect(typeof init?.body).toBe('string');
			expect(new Headers(init?.headers).get('Content-Encoding')).toBeNull();
		}
		expect(compression).not.toHaveBeenCalled();
	});

	it('compresses real 32-player snapshots for both POST and PUT without changing their JSON', async () => {
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
			Response.json(session)
		);
		vi.stubGlobal('fetch', fetch);
		const setup = largeState();
		await CloudService.createSession(setup);
		await CloudService.updateSession('id', 'test-token', setup);
		for (const [url, init] of fetch.mock.calls) {
			expect(new Headers(init?.headers).get('Content-Encoding')).toBe('gzip');
			const bytes = Buffer.from(await new Response(init?.body).arrayBuffer());
			const decoded = JSON.parse(gunzipSync(bytes).toString('utf8'));
			expect(Buffer.byteLength(JSON.stringify(decoded))).toBeGreaterThan(65_536);
			expect(decoded.snapshot.state.players).toEqual(setup.players);
			expect(decoded.snapshot.state.allRounds).toEqual(setup.allRounds);
			expect(decoded.snapshot.state.derivedRoundByes).toBeUndefined();
			expect(new Headers(init?.headers).get('X-Compact-Byes')).toBeNull();
			expect(bytes.length).toBeLessThan(1_048_576);
			if (url.endsWith('/snapshot')) {
				expect(init?.method).toBe('PUT');
				expect(new Headers(init?.headers).get('X-Session-Token')).toBe('test-token');
			} else expect(init?.method).toBe('POST');
		}
	});

	it('sends large JSON when CompressionStream is unavailable', async () => {
		vi.stubGlobal('CompressionStream', undefined);
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
			Response.json(session)
		);
		vi.stubGlobal('fetch', fetch);
		const setup = largeState();
		await CloudService.createSession(setup);
		const [, init] = fetch.mock.calls[0];
		expect(typeof init?.body).toBe('string');
		expect(new Headers(init?.headers).get('Content-Encoding')).toBeNull();
		expect(JSON.parse(init?.body as string).snapshot.state.allRounds).toEqual(setup.allRounds);
	});

	it('reports a compression failure and sends the existing JSON format', async () => {
		vi.stubGlobal(
			'CompressionStream',
			class {
				constructor() {
					throw new Error('Unavailable');
				}
			}
		);
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
			Response.json(session)
		);
		vi.stubGlobal('fetch', fetch);
		await CloudService.updateSession('id', 'test-token', largeState());
		const [, init] = fetch.mock.calls[0];
		expect(typeof init?.body).toBe('string');
		expect(new Headers(init?.headers).get('Content-Encoding')).toBeNull();
		expect(new Headers(init?.headers).get('X-Session-Token')).toBe('test-token');
		expect(warn).toHaveBeenCalledWith(
			'[CloudService] Could not compress tournament snapshot. Sending JSON.',
			expect.objectContaining({ error: expect.any(Error), bytes: expect.any(Number) })
		);
	});

	it('explains the size limit instead of suggesting another identical retry', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ error: 'Payload too large' }, { status: 413 }))
		);
		await expect(CloudService.createSession(structuredClone(state))).rejects.toThrow(
			'This tournament is too large to sync. You can continue playing on this device.'
		);
	});
});
