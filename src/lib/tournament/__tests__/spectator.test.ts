import { describe, it, expect } from 'vitest';
import { state } from '../core/state';
import { createTournamentSnapshot, restoreTournamentStateFromSnapshot } from '../sync/snapshot';
import { rankedStandings } from '../scoring/playerStats';
import { followPlayer } from '../followPlayer';
import type { TournamentState } from '$lib/stores/tournament.svelte';

describe('shared tournament views', () => {
	const leaderboard = [
		{ id: 'a', points: 20, pointsLost: 30, wins: 1, played: 4 },
		{ id: 'b', points: 17, pointsLost: 3, wins: 2, played: 4 },
		{ id: 'c', points: 10, pointsLost: 9, wins: 1, played: 1 },
		{ id: 'd', points: 0, pointsLost: 0, wins: 0, played: 0 }
	];
	it.each([
		['points', 'abcd'],
		['wins', 'bacd'],
		['winRatio', 'cbad'],
		['pointRatio', 'bcad']
	])('orders the full table by %s', (rankingCriteria, order) => {
		const rows = rankedStandings({ leaderboard, format: 'americano', rankingCriteria });
		expect(rows.map((p) => p.id).join('')).toBe(order);
		expect(rows.map((p) => p.currentRank)).toEqual([1, 2, 3, 4]);
	});
	it.each(['americano', 'mexicano'])(
		'breaks %s point ties by wins, draws and points conceded, then shares the place',
		(format) => {
			const scores = [
				{ id: 'fewer wins', wins: 1, draws: 3, pointsLost: 48 },
				{ id: 'fewer draws', wins: 2, draws: 0, pointsLost: 49 },
				{ id: 'more conceded', wins: 2, draws: 1, pointsLost: 51 },
				{ id: 'Bo', wins: 2, draws: 1, pointsLost: 50 },
				{ id: 'Ada', wins: 2, draws: 1, pointsLost: 50 }
			].map((p) => ({ ...p, points: 60, played: 5 }));
			for (const leaderboard of [scores, [...scores].reverse()]) {
				const rows = rankedStandings({ leaderboard, format });
				expect(rows.map((p) => p.currentRank)).toEqual([1, 1, 3, 4, 5]);
				expect(
					rows
						.slice(0, 2)
						.map((p) => p.id)
						.sort()
				).toEqual(['Ada', 'Bo']);
				expect(rows.slice(2).map((p) => p.id)).toEqual([
					'more conceded',
					'fewer draws',
					'fewer wins'
				]);
			}
		}
	);
	it('preserves shared ranks separately within each division', () => {
		const rows = rankedStandings({
			leaderboard: leaderboard.map((p, i) => ({
				...p,
				division: i === 1 ? 'B' : 'A',
				matchPoints: i === 3 ? 0 : 3
			})),
			format: 'division',
			tiebreaker: 'shared'
		});
		expect(rows.map((p) => [p.id, p.currentRank])).toEqual([
			['a', 1],
			['c', 1],
			['d', 3],
			['b', 1]
		]);
	});
	it('keeps ratings in the host backup while excluding every copy from the live snapshot', () => {
		const player = { id: 'p', name: 'Ada', skill: 8 };
		const fixture = {
			...state,
			players: [player],
			allRounds: [{ number: 1, matches: [], byes: [player] }],
			winnersCourtSetup: { players: [player] }
		};
		const backup = createTournamentSnapshot(fixture);
		expect(restoreTournamentStateFromSnapshot(backup).players).toEqual([player]);
		const publicData = createTournamentSnapshot(fixture, { shared: true });
		expect(JSON.stringify(publicData)).not.toContain('"skill":');
		expect(fixture.allRounds[0].byes[0].skill).toBe(8);
	});
	it('waits for the Mexicano draw and updates the same player when the new round arrives', () => {
		const players = ['Ada', 'Bo', 'Cia', 'Dan', 'Eva'].map((name, i) => ({ id: String(i), name }));
		const [ada, bo, cia, dan, eva] = players;
		const round = {
			number: 1,
			byes: [eva],
			matches: [{ court: 1, team1: [ada, bo], team2: [cia, dan] }]
		};
		const active = {
			format: 'mexicano',
			players,
			schedule: [round],
			courtFormat: 'custom',
			customCourtNames: ['Glass court']
		} as TournamentState;
		expect(followPlayer(active, eva.id)).toEqual({
			now: 'Resting · Round 1',
			detail: undefined,
			next: 'Your next matchup appears after this round.'
		});
		active.schedule.push({
			number: 2,
			byes: [dan],
			matches: [{ court: 1, team1: [ada, eva], team2: [bo, cia] }]
		});
		expect(followPlayer(active, eva.id)).toMatchObject({
			now: 'Round 2 · Glass court',
			detail: 'With Ada · Against Bo / Cia'
		});
		active.completedAt = 123;
		expect(followPlayer(active, eva.id)).toEqual({ now: 'Tournament finished' });
	});
});
