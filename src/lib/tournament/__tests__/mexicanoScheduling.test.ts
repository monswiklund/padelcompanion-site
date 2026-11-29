import { describe, expect, it } from 'vitest';
import {
	generateMexicanoFirstRound,
	generateMexicanoNextRound
} from '../scoring/mexicanoGenerator';
import {
	generateTeamMexicanoFirstRound,
	generateTeamMexicanoNextRound
} from '../scoring/teamMexicanoGenerator';
import { calculateUpdatedLeaderboard, type LeaderboardPlayer } from '../scoring/playerStats';

function players(count: number): LeaderboardPlayer[] {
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

type Round = ReturnType<typeof generateMexicanoNextRound>;
function assertRound(round: Round, roster: LeaderboardPlayer[], courts: number, size: number) {
	const active = round.matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id));
	const all = [...active, ...round.byes.map((p) => p.id)];
	expect(new Set(all).size).toBe(roster.length);
	expect(all).toHaveLength(roster.length);
	expect(new Set(all)).toEqual(new Set(roster.map((p) => p.id)));
	expect(new Set(round.matches.map((m) => m.court)).size).toBe(round.matches.length);
	expect(
		round.matches.every(
			(m) => m.team1.length === size && m.team2.length === size && m.court >= 1 && m.court <= courts
		)
	).toBe(true);
}
function finish(roster: LeaderboardPlayer[], round: Round) {
	return calculateUpdatedLeaderboard(
		roster,
		round.matches.map((m) => ({ ...m, score1: 12, score2: 12 })),
		round.byes
	);
}
function matchupKey(ids: (string | number)[]) {
	return [...ids].sort().join('|');
}

const preferredPartners = [
	{ player1Id: 'p2', player2Id: 'p3' },
	{ player1Id: 'p4', player2Id: 'p5' }
];

describe('Mexicano scheduling regressions', () => {
	it('fills a court with two fixed pairs instead of selecting the unpairable single', () => {
		const roster = players(5);
		const round = generateMexicanoNextRound({
			leaderboard: roster,
			manualByes: [],
			courts: 1,
			preferredPartners
		});
		expect(round.matches).toHaveLength(1);
		expect(round.byes.map((p) => p.id)).toEqual(['p1']);
		assertRound(round, roster, 1, 2);
	});

	it('accounts for every participant in randomized first rounds with two fixed pairs', () => {
		for (let draw = 0; draw < 30; draw++) {
			const roster = players(5);
			const [round] = generateMexicanoFirstRound(roster, 1, preferredPartners);
			expect(round.matches).toHaveLength(1);
			assertRound(round, roster, 1, 2);
		}
	});

	it.each(['individual', 'team'] as const)(
		'rotates limited courts fairly in %s Mexicano over eight drawn rounds',
		(mode) => {
			let roster = players(mode === 'team' ? 6 : 12);
			const opponents = new Set<string>();
			for (let index = 0; index < 8; index++) {
				const config = { leaderboard: roster, courts: 1, manualByes: [], scheduleLength: index };
				const round =
					mode === 'team'
						? generateTeamMexicanoNextRound(config)
						: generateMexicanoNextRound(config);
				assertRound(round, roster, 1, mode === 'team' ? 1 : 2);
				for (const m of round.matches)
					opponents.add(matchupKey([...m.team1, ...m.team2].map((p) => p.id)));
				roster = finish(roster, round);
				expect(
					Math.max(...roster.map((p) => p.played)) - Math.min(...roster.map((p) => p.played))
				).toBeLessThanOrEqual(1);
			}
			expect(opponents.size).toBeGreaterThan(3);
			if (mode === 'team')
				expect(roster.every((p) => new Set(p.playedAgainst).size >= 2)).toBe(true);
		}
	);

	it.each(['individual', 'team'] as const)(
		'selects late entrants promptly and respects manual rest in %s Mexicano',
		(mode) => {
			const roster = players(9).map((p, index) => ({
				...p,
				played: index === 8 ? 0 : 8,
				byeCount: index === 8 ? 0 : 4
			}));
			const config = { leaderboard: roster, courts: 1, manualByes: ['p1'] };
			const round =
				mode === 'team' ? generateTeamMexicanoNextRound(config) : generateMexicanoNextRound(config);
			const active = round.matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id));
			expect(active).toContain('p9');
			expect(active).not.toContain('p1');
			assertRound(round, roster, 1, mode === 'team' ? 1 : 2);
		}
	);

	it('mixes tied individual ranks across courts instead of keeping permanent quartets', () => {
		let roster = players(8);
		const groups = new Set<string>();
		for (let index = 0; index < 7; index++) {
			const round = generateMexicanoNextRound({ leaderboard: roster, courts: 2, manualByes: [] });
			for (const m of round.matches)
				groups.add(matchupKey([...m.team1, ...m.team2].map((p) => p.id)));
			roster = finish(roster, round);
		}
		expect(groups.size).toBeGreaterThan(2);
		expect(roster.every((p) => new Set(p.playedAgainst).size === 7)).toBe(true);
		expect(roster.every((p) => new Set(p.playedWith).size === 7)).toBe(true);
	});

	it.each(['individual', 'team'] as const)(
		'uses rotation credit without inflating actual played counts in %s Mexicano',
		(mode) => {
			const lateCount = mode === 'team' ? 2 : 4;
			let roster = players(8 + lateCount).map((p, i) => ({
				...p,
				played: i < 8 ? 50 : 0,
				rotationCredit: i < 8 ? 0 : 49
			}));
			const firstConfig = { leaderboard: roster, courts: 1, manualByes: [] };
			const first =
				mode === 'team'
					? generateTeamMexicanoNextRound(firstConfig)
					: generateMexicanoNextRound(firstConfig);
			expect(
				first.matches
					.flatMap((m) => [...m.team1, ...m.team2])
					.every((p) => Number(String(p.id).slice(1)) > 8)
			).toBe(true);
			roster = finish(roster, first) as typeof roster;
			expect(roster.slice(8).map((p) => p.played)).toEqual(Array(lateCount).fill(1));
			const secondConfig = { leaderboard: roster, courts: 1, manualByes: [] };
			const second =
				mode === 'team'
					? generateTeamMexicanoNextRound(secondConfig)
					: generateMexicanoNextRound(secondConfig);
			expect(
				second.matches
					.flatMap((m) => [...m.team1, ...m.team2])
					.every((p) => Number(String(p.id).slice(1)) <= 8)
			).toBe(true);
		}
	);

	it.each([
		[
			'oneTwo',
			[
				['p1|p2', 'p3|p4'],
				['p5|p6', 'p7|p8']
			]
		],
		[
			'oneThree',
			[
				['p1|p3', 'p2|p4'],
				['p5|p7', 'p6|p8']
			]
		],
		[
			'oneFour',
			[
				['p1|p4', 'p2|p3'],
				['p5|p8', 'p6|p7']
			]
		]
	] as const)(
		'preserves complete strict %s matches across multiple courts',
		(strategy, expected) => {
			const roster = players(8).map((p, i) => ({ ...p, points: 80 - 10 * i }));
			const round = generateMexicanoNextRound({
				leaderboard: roster,
				courts: 2,
				manualByes: [],
				pairingStrategy: strategy,
				strictStrategy: true
			});
			expect(
				round.matches.map((m) => [m.team1, m.team2].map((t) => matchupKey(t.map((p) => p.id))))
			).toEqual(expected);
		}
	);

	it('uses a fresh team opponent under unlimited repeats when equally ranked alternatives exist', () => {
		const roster = players(4);
		roster[0].playedAgainst = ['p2'];
		roster[1].playedAgainst = ['p1'];
		roster[2].playedAgainst = ['p4'];
		roster[3].playedAgainst = ['p3'];
		const round = generateTeamMexicanoNextRound({ leaderboard: roster, courts: 2, manualByes: [] });
		expect(round.matches.map((m) => matchupKey([m.team1[0].id, m.team2[0].id]))).not.toContain(
			'p1|p2'
		);
	});

	it('keeps strict individual rank patterns intact even with very unequal team totals', () => {
		const roster = players(4).map((p, i) => ({ ...p, points: 100 - 30 * i }));
		const round = generateMexicanoNextRound({
			leaderboard: roster,
			courts: 1,
			manualByes: [],
			pairingStrategy: 'oneTwo',
			strictStrategy: true
		});
		expect(
			round.matches.map((m) => [m.team1, m.team2].map((t) => matchupKey(t.map((p) => p.id))))
		).toEqual([['p1|p2', 'p3|p4']]);
	});

	it('preserves an available preferred pair when another player rests', () => {
		const roster = players(8);
		const round = generateMexicanoNextRound({
			leaderboard: roster,
			courts: 2,
			manualByes: ['p1'],
			preferredPartners
		});
		expect(round.matches).toHaveLength(1);
		for (const pair of preferredPartners) {
			const team = round.matches
				.flatMap((m) => [m.team1, m.team2])
				.find((t) => t.some((p) => p.id === pair.player1Id));
			if (team) expect(team.map((p) => p.id)).toContain(pair.player2Id);
		}
		assertRound(round, roster, 2, 2);
	});

	it('honors a valid locked court even when fewer courts can be filled', () => {
		const roster = players(4).map((p, i) => ({ ...p, lockedCourt: i === 0 ? 3 : undefined }));
		const round = generateMexicanoNextRound({ leaderboard: roster, courts: 3, manualByes: [] });
		expect(round.matches[0].court).toBe(3);
	});

	it('uses repeat limits per partnership instead of adding both teams together', () => {
		const roster = players(4).map((p, i) => ({ ...p, points: 40 - 10 * i }));
		roster[0].playedWith = ['p2', 'p3'];
		roster[1].playedWith = ['p1', 'p4'];
		roster[2].playedWith = ['p4', 'p1'];
		roster[3].playedWith = ['p3', 'p2'];
		const round = generateMexicanoNextRound({
			leaderboard: roster,
			courts: 1,
			manualByes: [],
			pairingStrategy: 'oneTwo',
			maxRepeats: 1
		});
		expect(
			round.matches.flatMap((m) => [m.team1, m.team2]).map((t) => matchupKey(t.map((p) => p.id)))
		).toEqual(['p1|p2', 'p3|p4']);
	});

	it('lets strict Team Mexicano patterns override repeat avoidance explicitly', () => {
		const roster = players(4).map((p, i) => ({ ...p, points: 40 - 10 * i }));
		roster[0].playedAgainst = ['p2'];
		roster[1].playedAgainst = ['p1'];
		roster[2].playedAgainst = ['p4'];
		roster[3].playedAgainst = ['p3'];
		const config = {
			leaderboard: roster,
			courts: 2,
			manualByes: [],
			pairingStrategy: 'oneTwo' as const,
			maxRepeats: 0
		};
		const strict = generateTeamMexicanoNextRound({ ...config, strictStrategy: true });
		const flexible = generateTeamMexicanoNextRound({ ...config, strictStrategy: false });
		expect(strict.matches.map((m) => matchupKey([m.team1[0].id, m.team2[0].id]))).toEqual([
			'p1|p2',
			'p3|p4'
		]);
		expect(flexible.matches.map((m) => matchupKey([m.team1[0].id, m.team2[0].id]))).not.toContain(
			'p1|p2'
		);
	});

	it('fills all possible courts for combinations of fixed pairs, singles and manual rest', () => {
		for (let count = 4; count <= 32; count++) {
			for (let pairCount = 1; pairCount <= Math.floor(count / 2); pairCount++) {
				const roster = players(count);
				const pairs = Array.from({ length: pairCount }, (_, i) => ({
					player1Id: roster[i * 2].id,
					player2Id: roster[i * 2 + 1].id
				}));
				for (const manualByes of [[], ['p1']]) {
					const round = generateMexicanoNextRound({
						leaderboard: roster,
						courts: 3,
						manualByes,
						preferredPartners: pairs
					});
					expect(round.matches).toHaveLength(
						Math.min(3, Math.floor((count - manualByes.length) / 4))
					);
					assertRound(round, roster, 3, 2);
					for (const pair of pairs) {
						if (manualByes.includes(String(pair.player1Id))) continue;
						const teams = round.matches.flatMap((m) => [m.team1, m.team2]);
						const team = teams.find((t) => t.some((p) => p.id === pair.player1Id));
						if (team) expect(team.map((p) => p.id)).toContain(pair.player2Id);
					}
				}
			}
		}
	});

	it('keeps optimal matches within nearby score bands', () => {
		const roster = players(8).map((p, i) => ({ ...p, points: i < 4 ? 100 - i : 10 - i }));
		const round = generateMexicanoNextRound({ leaderboard: roster, courts: 2, manualByes: [] });
		expect(
			round.matches.every((m) => {
				const points = [...m.team1, ...m.team2].map((p) => p.points || 0);
				return Math.max(...points) - Math.min(...points) <= 3;
			})
		).toBe(true);
	});

	it.each([64, 128])('keeps large %i participant schedules bounded and complete', (count) => {
		const started = performance.now();
		for (const mode of ['individual', 'team']) {
			let roster = players(count);
			for (let index = 0; index < 4; index++) {
				const size = mode === 'team' ? 1 : 2;
				const courts = count / (size * 2);
				const config = { leaderboard: roster, courts, manualByes: [] };
				const round =
					mode === 'team'
						? generateTeamMexicanoNextRound(config)
						: generateMexicanoNextRound(config);
				assertRound(round, roster, courts, size);
				roster = finish(roster, round);
			}
		}
		expect(performance.now() - started).toBeLessThan(3000);
	});

	it.each(['individual', 'team'] as const)(
		'accounts for all players from 4 through 32 over multiple %s rounds',
		(mode) => {
			for (let count = 4; count <= 32; count++) {
				for (const courts of [1, Math.max(1, Math.floor(count / 4)), Math.ceil(count / 2)]) {
					let roster = players(count);
					const size = mode === 'team' ? 1 : 2;
					const [first] =
						mode === 'team'
							? generateTeamMexicanoFirstRound(roster, courts)
							: generateMexicanoFirstRound(roster, courts);
					assertRound(first, roster, courts, size);
					for (let index = 0; index < 5; index++) {
						const config = { leaderboard: roster, courts, manualByes: index === 2 ? ['p1'] : [] };
						const round =
							mode === 'team'
								? generateTeamMexicanoNextRound(config)
								: generateMexicanoNextRound(config);
						expect(round.matches).toHaveLength(
							Math.min(courts, Math.floor((count - config.manualByes.length) / (size * 2)))
						);
						assertRound(round, roster, courts, size);
						roster = finish(roster, round);
					}
				}
			}
		}
	);
});

it('honors saved numeric player IDs when fixed pairs come from a name picker', () => {
	const players = Array.from({ length: 5 }, (_, id) => ({ id, name: String(id) }));
	const pairs = [
		{ player1Id: '0', player2Id: '1' },
		{ player1Id: '2', player2Id: '3' }
	];
	const [round] = generateMexicanoFirstRound(players, 1, pairs);
	expect(round.byes.map((p) => p.id)).toEqual([4]);
	expect(
		[round.matches[0].team1, round.matches[0].team2]
			.map((team) => team.map((p) => p.id).sort())
			.sort()
	).toEqual([
		[0, 1],
		[2, 3]
	]);
});
