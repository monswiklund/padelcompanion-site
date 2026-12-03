import { describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { copyLeaderboardToClipboard } from '../ui/setup/exportShare';
import { activeModal, showInputModal, showConfirmModal } from '../core/modals';
import { generateBracket, updateBracketResult } from '../bracket/bracketGeneration';
import { createTournamentSnapshot, parseTournamentSnapshot } from '../sync/snapshot';
import {
	getTournamentCloudLink,
	recoverLegacyCloudLink,
	saveTournamentCloudLink
} from '../sync/sessionLink';
import type { TournamentState } from '../core/state';

const players = Array.from({ length: 4 }, (_, i) => ({
	id: String(i + 1),
	name: 'Team ' + (i + 1)
}));
describe('mobile flow regressions', () => {
	it('copies the live results supplied by the caller', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal('navigator', { clipboard: { writeText } });
		try {
			await copyLeaderboardToClipboard({
				tournamentName: 'Mobile cup',
				leaderboard: [{ id: '1', name: 'Anna', points: 14 }]
			} as Parameters<typeof copyLeaderboardToClipboard>[0]);
			expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Anna: 14 pts'));
		} finally {
			vi.unstubAllGlobals();
		}
	});
	it('keeps the confirmation opened by an input callback', () => {
		showInputModal('Add', 'Name', () =>
			showConfirmModal('Switch?', 'Confirm switch', 'Confirm', () => {})
		);
		get(activeModal)?.onConfirm?.('Late Player');
		expect(get(activeModal)?.title).toBe('Switch?');
		activeModal.set(null);
	});
	it('does not advance a bracket with missing, negative or decimal scores', () => {
		const bracket = generateBracket(players);
		for (const [a, b] of [
			[null, 4],
			[-1, 4],
			[6.5, 4]
		] as const) {
			const updated = updateBracketResult(bracket, 1, a, b);
			expect(updated.matches.find((m) => m.round === 2)?.team1Id).toBeNull();
		}
	});
	it('clearing a semifinal result clears downstream results', () => {
		let bracket = generateBracket(players);
		bracket = updateBracketResult(bracket, 1, 6, 4);
		bracket = updateBracketResult(bracket, 2, 6, 4);
		bracket = updateBracketResult(bracket, 3, 6, 4);
		const cleared = updateBracketResult(bracket, 1, null, 4);
		expect(cleared.matches.find((m) => m.round === 2)).toMatchObject({
			team1Id: null,
			score1: null,
			score2: null,
			winnerId: null,
			completed: false
		});
	});
	it('exports completion and rejects malformed match data and unsupported versions', () => {
		const snapshot = createTournamentSnapshot({
			format: 'americano',
			players,
			schedule: [],
			leaderboard: [],
			completedAt: 1,
			isLocked: true,
			currentRound: 1
		} as unknown as TournamentState);
		expect(parseTournamentSnapshot(JSON.stringify(snapshot)).metadata.status).toBe('completed');
		expect(() =>
			parseTournamentSnapshot(JSON.stringify({ ...snapshot, snapshotSchemaVersion: 99 }))
		).toThrow();
		expect(() =>
			parseTournamentSnapshot(
				JSON.stringify({
					...snapshot,
					state: {
						...snapshot.state,
						schedule: [{ matches: [{ court: 1, team1: [null], team2: players }] }]
					}
				})
			)
		).toThrow();
	});
	it('rejects malformed nested imported results before rendering', () => {
		const snapshot = createTournamentSnapshot({
			format: 'americano',
			players,
			schedule: [],
			leaderboard: [],
			isLocked: false,
			currentRound: 0
		} as unknown as TournamentState);
		for (const bad of [
			{ leaderboard: [null] },
			{ bracket: { teams: players, matches: [null], numRounds: 2 } },
			{
				winnersCourt: {
					sides: {
						A: { courts: [{ team1: [null], team2: players }], history: [], queue: [], round: 1 }
					}
				}
			}
		]) {
			expect(() =>
				parseTournamentSnapshot(
					JSON.stringify({ ...snapshot, state: { ...snapshot.state, ...bad } })
				)
			).toThrow();
		}
	});
	it('keeps cloud links separate even when tournament names match', () => {
		const storage = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => storage.get(k) ?? null,
			setItem: (k: string, v: string) => storage.set(k, v)
		});
		try {
			const link = { sessionId: 'session-a', shareCode: 'A', updatedAt: 'now' };
			saveTournamentCloudLink('id-a', link);
			saveTournamentCloudLink('__active', link);
			expect(getTournamentCloudLink('id-b')).toBeNull();
			expect(getTournamentCloudLink('id-a')).toEqual(link);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

it.each(['americano', 'mexicano'])(
	'names the %s leaders in new and previously saved history',
	async (format) => {
		const { getHistory, saveToHistory } = await import('../history/repository');
		const data = {
			format,
			players: [],
			schedule: [],
			hideLeaderboard: true,
			leaderboard: [
				{ id: '1', name: 'Bo', played: 3, points: 36, pointsLost: 36, wins: 1, draws: 0 },
				{ id: '2', name: 'Ada', played: 3, points: 36, pointsLost: 36, wins: 1, draws: 1 }
			]
		} as unknown as TournamentState;
		const storage = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => storage.get(key) ?? null,
			setItem: (key: string, value: string) => storage.set(key, value)
		});
		try {
			expect(saveToHistory(data).summary.winner).toBe('Ada');
			data.leaderboard[0].draws = 1;
			const tied = saveToHistory(data);
			expect(tied.summary.winner).toBe('Bo & Ada');
			tied.summary.winner = 'Bo';
			storage.set('padel_history_v1', JSON.stringify([tied]));
			expect(getHistory()[0].summary.winner).toBe('Bo & Ada');
			data.leaderboard = [{ id: '1', name: 'Bo', played: 0 }];
			expect(saveToHistory(data).summary.winner).toBe('No winner');
		} finally {
			vi.unstubAllGlobals();
		}
	}
);

it('uses the division standings for new and previously saved history', async () => {
	const { saveToHistory, getHistory } = await import('../history/repository');
	const storage = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => storage.get(key) ?? null,
		setItem: (key: string, value: string) => storage.set(key, value)
	});
	try {
		const data = {
			format: 'division',
			players: [],
			schedule: [],
			tiebreaker: 'difference',
			leaderboard: [
				{ name: 'Bo', division: 'A', matchPoints: 3, points: 50, pointsLost: 42 },
				{ name: 'Anna', division: 'A', matchPoints: 6, points: 44, pointsLost: 41 },
				{ name: 'Carl', division: 'B', matchPoints: 3, points: 27, pointsLost: 20 },
				{ name: 'Dana', division: 'B', matchPoints: 3, points: 30, pointsLost: 28 }
			]
		} as unknown as TournamentState;
		const record = saveToHistory(data);
		expect(record.summary.winner).toBe('A: Anna · B: Carl');
		record.summary.winner = 'Bo';
		storage.set('padel_history_v1', JSON.stringify([record]));
		expect(getHistory()[0].summary.winner).toBe('A: Anna · B: Carl');
		data.tiebreaker = 'most_won';
		expect(saveToHistory(data).summary.winner).toBe('A: Anna · B: Dana');
		data.tiebreaker = 'shared';
		expect(saveToHistory(data).summary.winner).toBe('A: Anna · B: Carl & Dana');
		data.schedule = [
			{
				number: 8,
				name: 'Final',
				completed: true,
				byes: [],
				matches: [
					{
						court: 1,
						team1: [{ id: 'a', name: 'Anna', division: 'A' }],
						team2: [{ id: 'b', name: 'Bo', division: 'A' }],
						score1: 10,
						score2: 14
					}
				]
			}
		];
		expect(saveToHistory(data).summary.winner).toBe('A: Bo · B: Carl & Dana');
	} finally {
		vi.unstubAllGlobals();
	}
});

it('recovers the matching legacy session even if the name and active link belong to a later event', async () => {
	const wrong = { id: 'later', shareCode: 'LATER', editToken: 'later-test-token' };
	const right = { id: 'first', shareCode: 'FIRST', editToken: 'first-test-token' };
	vi.stubGlobal('localStorage', {
		getItem: () => JSON.stringify({ Cup: wrong, __active: wrong, 'Previous name': right })
	});
	const fetch = vi.fn(async (url: string) => {
		const session = url.split('?')[0].endsWith('FIRST') ? right : wrong;
		return Response.json({
			id: session.id,
			snapshot: { state: { sessionStartedAt: session === right ? 10 : 20 } }
		});
	});
	vi.stubGlobal('fetch', fetch);
	try {
		expect(await recoverLegacyCloudLink('Cup', 10)).toMatchObject({
			sessionId: 'first',
			shareCode: 'FIRST'
		});
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(await recoverLegacyCloudLink('Cup', 30)).toBeNull();
	} finally {
		vi.unstubAllGlobals();
	}
});
