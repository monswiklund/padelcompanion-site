import { describe, expect, it } from 'vitest';
import {
	calculateUpdatedLeaderboard,
	rankDivisionTeams,
	rankedStandings,
	rankingLabels,
	rankingValue,
	sortLeaderboard,
	standingMetric,
	type LeaderboardPlayer
} from '../scoring/playerStats';
import { generateMexicanoNextRound } from '../scoring/mexicanoGenerator';
import { generateTeamMexicanoNextRound } from '../scoring/teamMexicanoGenerator';
import { generateAmericanoSchedule, generateTeamSchedule } from '../scoring/americanoCore';
import { scheduleAfterRest } from '../scoring/manualRest';
import { bookingPlan, fixedSetupRounds } from '../booking';
import {
	generateWinnersCourt,
	queueLatePlayer,
	recordCourtResult,
	type WCSideState
} from '../winnersCourt/winnersCourtCore';
import { isValidScoreValue, parseScoreInput, validateMatchScore } from '../scoring/scoreValidation';
import { currentReportingMatches, reportError } from '../scoring/playerReports';
import { generateSemifinalRounds } from '../scoring/playoffGenerator';
import { divisionRosterError } from '../scoring/divisionGenerator';
import { followPlayer } from '../followPlayer';
import type { Round, TournamentState } from '$lib/stores/tournament.svelte';

function makePlayers(count: number): LeaderboardPlayer[] {
	return Array.from({ length: count }, (_, i) => ({
		id: `p${i + 1}`,
		name: `Player ${i + 1}`,
		points: 0,
		played: 0,
		pointsLost: 0,
		wins: 0,
		losses: 0,
		draws: 0,
		matchPoints: 0,
		byeCount: 0,
		playedWith: [],
		playedAgainst: []
	}));
}

describe('playerStats regressions', () => {
	it('maintains strict transitivity for winRatio and pointRatio without epsilon cycles', () => {
		// Previously 0.001 epsilon could break transitivity across closely spaced ratios.
		const winRatioPlayers = [
			{ id: 'a', points: 10, pointsLost: 10, wins: 1000, played: 2001 }, // 0.49975
			{ id: 'b', points: 20, pointsLost: 20, wins: 1, played: 2 }, // 0.50000
			{ id: 'c', points: 30, pointsLost: 30, wins: 1001, played: 2000 }, // 0.50050
			{ id: 'd', points: 0, pointsLost: 0, wins: 0, played: 0 }
		];
		const pointRatioPlayers = [
			{ id: 'a', points: 500, pointsLost: 501, wins: 1, played: 2 }, // 500/1001 = 0.49950
			{ id: 'b', points: 1, pointsLost: 1, wins: 1, played: 2 }, // 1/2 = 0.50000
			{ id: 'c', points: 501, pointsLost: 500, wins: 1, played: 2 }, // 501/1001 = 0.50050
			{ id: 'd', points: 0, pointsLost: 0, wins: 0, played: 1 } // 0 total points played
		];

		for (const [criteria, group, expected] of [
			['winRatio', winRatioPlayers, ['c', 'b', 'a', 'd']],
			['pointRatio', pointRatioPlayers, ['c', 'b', 'a', 'd']]
		] as const) {
			const baseline = sortLeaderboard(group, criteria).map((p) => p.id);
			expect(baseline).toEqual(expected);
			// All 4-element rotations & reversals must produce the exact same total order.
			for (let shift = 0; shift < group.length; shift++) {
				const rotated = [...group.slice(shift), ...group.slice(0, shift)];
				expect(sortLeaderboard(rotated, criteria).map((p) => p.id)).toEqual(expected);
				expect(sortLeaderboard([...rotated].reverse(), criteria).map((p) => p.id)).toEqual(expected);
			}
		}
	});

	it('supports avgPoints in rankingLabels, rankingValue, standingMetric, and rankedStandings', () => {
		expect(rankingLabels.avgPoints).toBe('Avg pts');
		const p1 = { id: '1', name: 'Ada', points: 30, pointsLost: 18, wins: 1, played: 2 };
		const p2 = { id: '2', name: 'Bo', points: 42, pointsLost: 30, wins: 1, played: 3 };
		const p3 = { id: '3', name: 'Cia', points: 0, pointsLost: 0, wins: 0, played: 0 };
		expect(rankingValue(p1, 'avgPoints')).toBe(15);
		expect(rankingValue(p2, 'avgPoints')).toBe(14);
		expect(rankingValue(p3, 'avgPoints')).toBe(0);
		expect(standingMetric(p1, 'avgPoints')).toBe('15.0 avg pts');
		expect(
			rankedStandings({
				leaderboard: [p2, p3, p1],
				format: 'americano',
				rankingCriteria: 'avgPoints'
			}).map((p) => p.id)
		).toEqual(['1', '2', '3']);
	});

	it('applies shared ranks, hasMatchResult, and draws tie-breaker to team and teamMexicano', () => {
		const roster = [
			{ id: 't1', points: 24, pointsLost: 24, wins: 0, draws: 2, played: 2 },
			{ id: 't2', points: 24, pointsLost: 24, wins: 0, draws: 2, played: 2 },
			{ id: 't3', points: 24, pointsLost: 24, wins: 0, draws: 1, played: 2 },
			{ id: 't4', points: 0, pointsLost: 0, wins: 0, draws: 0, played: 0 }
		];
		for (const format of ['team', 'teamMexicano']) {
			const rows = rankedStandings({ leaderboard: [...roster].reverse(), format });
			expect(rows.map((r) => [r.id, r.currentRank])).toEqual([
				['t2', 1],
				['t1', 1],
				['t3', 3],
				['t4', 4]
			]);
		}
	});

	it('skips unscored matches in calculateUpdatedLeaderboard instead of counting 0-0 draws', () => {
		const roster = makePlayers(4);
		const updated = calculateUpdatedLeaderboard(roster, [
			{ court: 1, team1: [roster[0], roster[1]], team2: [roster[2], roster[3]] },
			{
				court: 2,
				team1: [roster[0], roster[2]],
				team2: [roster[1], roster[3]],
				score1: null,
				score2: null
			}
		]);
		expect(updated.every((p) => p.played === 0 && p.draws === 0 && p.matchPoints === 0)).toBe(true);
	});

	it('orders divisions by divisionId and divisions[].order while keeping string fallback', () => {
		const divisions = [
			{ id: 'div-top', name: 'Zeta', order: 0 },
			{ id: 'div-low', name: 'Alpha', order: 1 }
		];
		const teams = [
			{ id: '1', divisionId: 'div-low', division: 'Alpha', matchPoints: 6, points: 20, pointsLost: 10 },
			{ id: '2', divisionId: 'div-top', division: 'Zeta', matchPoints: 3, points: 15, pointsLost: 12 },
			{ id: '3', divisionId: 'div-top', division: 'Zeta', matchPoints: 3, points: 15, pointsLost: 12 }
		];
		const ranked = rankDivisionTeams(teams, 'shared', divisions);
		expect(ranked.filter((t) => t.divisionId === 'div-top').map((t) => t.currentRank)).toEqual([
			1, 1
		]);
		const standings = rankedStandings({
			leaderboard: teams,
			format: 'division',
			tiebreaker: 'shared',
			divisions
		});
		expect(standings.map((t) => t.id)).toEqual(['2', '3', '1']);
	});
});

describe('Mexicano & Team Mexicano regressions', () => {
	it('does not bridge a 50-vs-10 bimodal split even when top four already met', () => {
		const roster = makePlayers(8).map((p, i) => ({
			...p,
			points: i < 4 ? 50 : 10,
			played: 3,
			playedWith: i < 4 ? ['p1', 'p2', 'p3', 'p4'].filter((id) => id !== p.id) : [],
			playedAgainst: i < 4 ? ['p1', 'p2', 'p3', 'p4'].filter((id) => id !== p.id) : []
		}));
		const indRound = generateMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 2
		});
		for (const m of indRound.matches) {
			const pts = [...m.team1, ...m.team2].map((p) => p.points || 0);
			expect(Math.max(...pts) - Math.min(...pts)).toBe(0);
		}

		const teamRound = generateTeamMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 4
		});
		for (const m of teamRound.matches) {
			expect(Math.abs((m.team1[0].points || 0) - (m.team2[0].points || 0))).toBe(0);
		}
	});

	it('respects active rankingCriteria and tie-breakers when seeding Mexicano and Team Mexicano', () => {
		// Ranked by wins: p4(3 wins), p3(2 wins), p2(1 win), p1(0 wins), though points are reversed.
		const roster = makePlayers(4).map((p, i) => ({
			...p,
			points: 40 - i * 5,
			wins: i,
			draws: 0,
			pointsLost: 20,
			played: 3
		}));
		const indRound = generateMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 1,
			pairingStrategy: 'oneTwo',
			strictStrategy: true,
			rankingCriteria: 'wins'
		});
		// Top 2 by wins are p4 and p3 vs p2 and p1.
		expect(indRound.matches[0].team1.map((p) => p.id).sort()).toEqual(['p3', 'p4']);

		const teamRound = generateTeamMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 2,
			pairingStrategy: 'oneTwo',
			strictStrategy: true,
			rankingCriteria: 'wins'
		});
		expect(teamRound.matches[0].team1.concat(teamRound.matches[0].team2).map((p) => p.id).sort()).toEqual([
			'p3',
			'p4'
		]);
	});

	it('keeps explicit rank strategies within 4-player rank blocks on non-strict fallback', () => {
		const roster = makePlayers(8).map((p, i) => ({
			...p,
			points: 40 - i,
			played: 1,
			// Immediate partner repeat for oneThree (p1+p3 and p2+p4) forces fallback within block 1..4.
			playedWith:
				i === 0 ? ['p3'] : i === 2 ? ['p1'] : i === 1 ? ['p4'] : i === 3 ? ['p2'] : []
		}));
		const round = generateMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 2,
			pairingStrategy: 'oneThree',
			strictStrategy: false
		});
		const court1Ids = [...round.matches[0].team1, ...round.matches[0].team2].map((p) => p.id).sort();
		const court2Ids = [...round.matches[1].team1, ...round.matches[1].team2].map((p) => p.id).sort();
		expect(court1Ids).toEqual(['p1', 'p2', 'p3', 'p4']);
		expect(court2Ids).toEqual(['p5', 'p6', 'p7', 'p8']);
	});

	it('sorts Team Mexicano Court 1 by top combined standings rather than rested 0-pt teams', () => {
		const roster = [
			{ id: 't1', name: 'Top 1', points: 30, played: 1, playedAgainst: ['t2'] },
			{ id: 't2', name: 'Top 2', points: 28, played: 1, playedAgainst: ['t1'] },
			{ id: 't3', name: 'Mid 1', points: 20, played: 1, playedAgainst: ['t4'] },
			{ id: 't4', name: 'Mid 2', points: 18, played: 1, playedAgainst: ['t3'] },
			{ id: 't5', name: 'Rested 1', points: 0, played: 0, byeCount: 1, playedAgainst: [] },
			{ id: 't6', name: 'Rested 2', points: 0, played: 0, byeCount: 1, playedAgainst: [] }
		];
		const round = generateTeamMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 2
		});
		expect(round.matches[0].court).toBe(1);
		expect(round.matches[0].team1[0].points).toBeGreaterThan(0);
		expect(round.matches[1].court).toBe(2);
		expect(round.matches[1].team1[0].points).toBe(0);
	});

	it('handles numeric IDs in manualByes for both Mexicano and Team Mexicano', () => {
		const numericRoster = Array.from({ length: 6 }, (_, i) => ({
			id: i + 1,
			name: `Entrant ${i + 1}`,
			points: 10 - i,
			played: 1
		}));
		const ind = generateMexicanoNextRound({
			leaderboard: numericRoster,
			manualByes: ['1', '2'],
			courts: 2
		});
		expect(ind.byes.map((p) => p.id)).toEqual([1, 2]);
		expect(ind.matches).toHaveLength(1);

		const team = generateTeamMexicanoNextRound({
			leaderboard: numericRoster,
			manualByes: ['1'],
			courts: 3
		});
		expect(team.byes.map((p) => p.id)).toContain(1);
		expect(team.matches).toHaveLength(2);
	});
});

describe('manualRest and bookedRounds regressions', () => {
	it('repacks deferred matches cleanly without half-empty fragmentation and handles numeric IDs', () => {
		const numericPlayers = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
		const schedule = generateAmericanoSchedule({ players: numericPlayers, courts: 2 });
		const revised = scheduleAfterRest(
			schedule as unknown as Round[],
			1,
			numericPlayers as any,
			2,
			['1']
		)!;
		expect(revised).not.toBeNull();
		// Round 2 has 1 match (7 players available), remaining 11 matches pack into 6 rounds (5 full + 1 final).
		expect(revised[1].matches).toHaveLength(1);
		expect(revised[1].byes?.some((p) => (p.id as unknown as number) === 1)).toBe(true);
		const tailMatches = revised.slice(2).map((r) => r.matches.length);
		expect(tailMatches.filter((len) => len < 2).length).toBeLessThanOrEqual(1);
		expect(revised.flatMap((r) => r.matches)).toHaveLength(schedule.flatMap((r) => r.matches).length);
	});

	it.each([
		[20, 3, 3],
		[20, 3, 6],
		[20, 4, 3],
		[20, 4, 6],
		[24, 4, 6],
		[24, 5, 3],
		[33, 6, 3],
		[33, 4, 5]
	])('balances %i players on %i courts in %i booked rounds (including 20/24/33p)', (count, courts, bookedRounds) => {
		const roster = makePlayers(count);
		const full = generateAmericanoSchedule({ players: roster, courts });
		const booked = generateAmericanoSchedule({ players: roster, courts, bookedRounds });
		const played = new Map(roster.map((p) => [p.id, 0]));
		for (const round of booked.slice(0, bookedRounds)) {
			expect(round.matches).toHaveLength(courts);
			for (const m of round.matches) {
				for (const p of [...m.team1, ...m.team2]) played.set(p.id, played.get(p.id)! + 1);
			}
		}
		const counts = [...played.values()];
		expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
		expect(booked.flatMap((r) => r.matches)).toHaveLength(full.flatMap((r) => r.matches).length);
	});

	it('supports bookedRounds in generateTeamSchedule and passes bookedRounds from booking.ts', () => {
		const teams = makePlayers(7);
		const full = generateTeamSchedule({ players: teams, courts: 2 });
		const setup = {
			format: 'team' as const,
			players: teams as any,
			courts: 2,
			balanceByLevel: false,
			scoringMode: 'time' as const,
			pointsPerMatch: 15,
			bookingMinutes: 46
		};
		const plan = bookingPlan(setup);
		expect(plan.fitting).toBe(3);
		const rounds = fixedSetupRounds(setup);
		expect(rounds.flatMap((r) => r.matches)).toHaveLength(full.flatMap((r) => r.matches).length);
		const games = plan.bookedCounts.map((c) => c.min);
		expect(Math.max(...games) - Math.min(...games)).toBeLessThanOrEqual(1);
	});
});

describe('Winners Court, validation, reporting, playoffs, divisions & followPlayer regressions', () => {
	it('handles empty Winners Court roster in queueLatePlayer, >6 pools, and clearing court winner', () => {
		const pool: WCSideState = { courts: [], queue: [], round: 1, history: [] };
		queueLatePlayer(pool, { id: 'late', name: 'Late', side: 'A' });
		expect(pool.queue[0].rotationCredit).toBe(0);

		const multiPlayers = Array.from({ length: 32 }, (_, i) => ({
			id: `p${i + 1}`,
			name: `P${i + 1}`,
			side: String.fromCharCode(65 + Math.floor(i / 4))
		}));
		const courtsPerPool = Object.fromEntries(
			Array.from({ length: 8 }, (_, i) => [String.fromCharCode(65 + i), 1])
		);
		const wc = generateWinnersCourt(multiPlayers, { poolCount: 8, courtsPerPool, twist: true });
		expect(Object.keys(wc.sides)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

		const marked = recordCourtResult(wc, 'A', 0, 1);
		expect(marked.sides.A.courts[0].winner).toBe(1);
		const cleared = recordCourtResult(marked, 'A', 0, null);
		expect(cleared.sides.A.courts[0].winner).toBeNull();
	});

	it('enforces <= 999 score bound in scoreValidation and reportError across all modes', () => {
		expect(isValidScoreValue(999)).toBe(true);
		expect(isValidScoreValue(1000)).toBe(false);
		expect(parseScoreInput('999')).toBe(999);
		expect(parseScoreInput('1000')).toBeNull();
		expect(
			validateMatchScore({ score1: 1000, score2: 0 }, { scoringMode: 'time', pointsPerMatch: 11 })
		).toBeTruthy();

		const roster = makePlayers(4);
		const timedState = {
			format: 'americano',
			isLocked: true,
			players: roster,
			scoringMode: 'time' as const,
			pointsPerMatch: 11,
			schedule: [{ number: 1, matches: [{ court: 1, team1: [roster[0], roster[1]], team2: [roster[2], roster[3]] }] }]
		};
		const [timedMatch] = currentReportingMatches(timedState);
		expect(reportError(timedMatch, { score1: 1000, score2: 10 })).toBeTruthy();
		expect(reportError(timedMatch, { score1: 999, score2: 10 })).toBeNull();

		const bracketState = {
			format: 'bracket',
			isLocked: true,
			players: roster,
			bracket: {
				matches: [{ id: 1, round: 1, completed: false, isBye: false, team1Id: 'p1', team2Id: 'p2' }]
			}
		};
		const [bracketMatch] = currentReportingMatches(bracketState);
		expect(reportError(bracketMatch, { score1: 1000, score2: 5 })).toBeTruthy();
		expect(reportError(bracketMatch, { score1: 6, score2: 4 })).toBeNull();
	});

	it('respects allowPlayerReports: false and supports dual and double-elimination brackets', () => {
		const roster = makePlayers(4);
		expect(
			currentReportingMatches({
				format: 'americano',
				isLocked: true,
				allowPlayerReports: false,
				players: roster,
				schedule: [{ number: 1, matches: [{ court: 1, team1: [roster[0], roster[1]], team2: [roster[2], roster[3]] }] }]
			})
		).toEqual([]);

		const dual = currentReportingMatches({
			format: 'bracket',
			isLocked: true,
			players: roster,
			bracket: {
				matchesA: [{ id: 1, round: 1, completed: false, isBye: false, team1Id: 'p1', team2Id: 'p2' }],
				matchesB: [{ id: 2, round: 1, completed: false, isBye: false, team1Id: 'p3', team2Id: 'p4' }],
				grandFinal: { id: 3, round: 2, completed: false, isBye: false, team1Id: null, team2Id: null }
			}
		});
		expect(dual).toHaveLength(2);

		const doubleElim = currentReportingMatches({
			format: 'bracket',
			isLocked: true,
			players: roster,
			bracket: {
				winnersMatches: [{ id: 10, round: 1, completed: false, isBye: false, team1Id: 'p1', team2Id: 'p2' }],
				losersMatches: [{ id: 11, round: 1, completed: false, isBye: false, team1Id: 'p3', team2Id: 'p4' }],
				grandFinal: null
			}
		});
		expect(doubleElim).toHaveLength(2);
	});

	it('uses custom court names in Winners Court and non-resting labels in Division playoffs', () => {
		const roster = makePlayers(6).map((p) => ({ ...p, division: 'A', divisionId: 'A' }));
		const wcState = {
			format: 'winners-court',
			courtFormat: 'custom',
			customCourtNames: ['Center Glass'],
			players: roster,
			schedule: [],
			winnersCourt: {
				twist: true,
				sides: {
					A: {
						round: 2,
						courts: [
							{
								id: 1,
								team1: [roster[0], roster[1]],
								team2: [roster[2], roster[3]],
								score1: 0,
								score2: 0,
								winner: null
							}
						],
						queue: [roster[4], roster[5]],
						history: []
					}
				}
			}
		} as unknown as TournamentState;
		expect(followPlayer(wcState, 'p1').now).toBe('Pool A · Round 2 · Center Glass');

		const divState = {
			format: 'division',
			courtFormat: 'court',
			customCourtNames: [],
			players: roster,
			schedule: [
				{
					number: 6,
					name: 'Semifinal',
					completed: true,
					matches: [
						{ court: 1, team1: [roster[0]], team2: [roster[3]], score1: 14, score2: 10 },
						{ court: 2, team1: [roster[1]], team2: [roster[2]], score1: 14, score2: 12 }
					],
					byes: [roster[4], roster[5]]
				},
				{
					number: 7,
					name: 'Final',
					completed: false,
					matches: [{ court: 1, team1: [roster[0]], team2: [roster[1]] }],
					byes: [roster[2], roster[3], roster[4], roster[5]]
				}
			]
		} as unknown as TournamentState;
		expect(followPlayer(divState, 'p4').now).toBe('Eliminated');
		expect(followPlayer(divState, 'p5').now).toBe('Not in playoffs');
	});

	it('guards missing playoff entrants and orphaned divisionIds cleanly', () => {
		const roster = Array.from({ length: 4 }, (_, i) => ({
			id: i + 1,
			name: `Team ${i + 1}`,
			divisionId: 'A'
		}));
		const rounds = generateSemifinalRounds({
			players: roster as any,
			divisions: [{ id: 'A', name: 'A', courts: 2, order: 0 }],
			schedule: [],
			leaderboard: [
				...roster.map((p, i) => ({ ...p, matchPoints: 10 - i, points: 20, pointsLost: 10, wins: 1 })),
				{ id: 999, name: 'Ghost', matchPoints: 99, points: 99, pointsLost: 0, wins: 9, divisionId: 'A' }
			]
		});
		expect(rounds).toHaveLength(1);
		expect(rounds[0].matches.flatMap((m) => [...m.team1, ...m.team2]).every(Boolean)).toBe(true);

		expect(
			divisionRosterError(
				[{ id: '1', name: 'Team 1', divisionId: 'missing-div' }, { id: '2', name: 'Team 2', divisionId: 'A' }],
				[{ id: 'A', name: 'A', courts: 1, order: 0 }]
			)
		).toContain('valid division');
		expect(divisionRosterError(roster as any, [])).toContain('division');
	});
});
