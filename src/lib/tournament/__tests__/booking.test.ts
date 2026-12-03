import { it, expect } from 'vitest';
import { bookingPlan, fixedSetupRounds, matchGoalFeedback, setupStartError } from '../booking';
import { divisionBuffer, roundMinutes } from '../ui/components/scheduleTiming';

const roster = (n: number) =>
	Array.from({ length: n }, (_, i) => ({ id: String(i), name: 'Player ' + i }));
function plan(n: number, courts: number, format: Parameters<typeof bookingPlan>[0]['format']) {
	return bookingPlan({ players: roster(n), format, courts, balanceByLevel: false });
}
it('counts full draws and court-limited rests before play starts', () => {
	for (const [n, courts, rounds, games] of [
		[8, 2, 7, 7],
		[8, 1, 14, 7],
		[6, 1, 9, 6],
		[8, 9, 7, 7]
	]) {
		const preview = plan(n, courts, 'americano');
		expect(preview.rounds).toBe(rounds);
		expect(preview.counts.every((p) => p.min === games && p.max === games)).toBe(true);
	}
	const teams = plan(5, 2, 'team');
	expect(teams.rounds).toBe(5);
	expect(teams.counts.every((p) => p.min === 4 && p.max === 4)).toBe(true);
});
it('includes staggered semifinals, finals and the existing warm-up allowance', () => {
	const players = roster(7).map((p, i) => ({ ...p, divisionId: i < 4 ? 'A' : 'B' }));
	const divisions = ['A', 'B'].map((id, order) => ({ id, name: id, order, color: '', courts: 1 }));
	const preview = bookingPlan({
		format: 'division',
		players,
		divisions,
		courts: 1,
		balanceByLevel: false
	});
	expect(preview.rounds).toBe(9);
	expect(preview.counts[0]).toMatchObject({ min: 4, max: 5 });
	expect(preview.counts[6]).toMatchObject({ min: 2, max: 2 });
	expect(divisionBuffer('division', preview.rounds)).toBe(4);
});
it('skips bracket byes and splits simultaneous matches over available courts', () => {
	const preview = plan(5, 1, 'bracket');
	expect(preview.rounds).toBe(4);
	expect(preview.counts.map((p) => p.max).sort()).toEqual([2, 2, 2, 3, 3]);
	expect(preview.counts.every((p) => p.min === 1)).toBe(true);
	expect(plan(8, 2, 'bracket').rounds).toBe(4);
});
it('uses active slots for open rotations and configured minutes for timed play', () => {
	expect(plan(13, 2, 'mexicano')).toMatchObject({ slots: 8, dynamic: true });
	expect(plan(7, 2, 'teamMexicano')).toMatchObject({ slots: 4, unit: 'team', dynamic: true });
	expect(plan(13, 2, 'winners-court')).toMatchObject({ slots: 12, dynamic: true });
	expect(roundMinutes({ scoringMode: 'time', pointsPerMatch: 11, matchDuration: 15 })).toBe(11);
});

it('projects individual fixed-pair slots within the booking', () => {
	for (const [n, courts, pairs, pairedGames, soloGames] of [
		[5, 1, 1, 12, 8],
		[5, 1, 2, 12, 0],
		[9, 2, 4, 12, 0],
		[7, 1, 3, 8, 0],
		[8, 2, 2, 12, 12],
		[12, 2, 6, 8, 0]
	]) {
		const preview = bookingPlan({
			format: 'mexicano',
			players: roster(n),
			courts,
			balanceByLevel: false,
			bookingMinutes: 180,
			preferredPartners: Array.from({ length: pairs }, (_, i) => ({
				id: String(i),
				player1Id: String(2 * i),
				player2Id: String(2 * i + 1)
			}))
		});
		expect(preview.bookedCounts).toHaveLength(n);
		for (const row of preview.bookedCounts) {
			const games = Number(row.name.split(' ')[1]) < pairs * 2 ? pairedGames : soloGames;
			expect([row.min, row.max]).toEqual([games, games]);
		}
	}
});

it('balances the booked rounds and preserves every original fixture for later play', () => {
	for (const [n, courts, duration, horizon] of [
		[13, 2, 15, 6],
		[20, 3, 10, 6],
		[9, 2, 12, 3],
		[8, 1, 10, 6],
		[15, 3, 10, 15],
		[28, 6, 10, 6]
	]) {
		for (const balanceByLevel of [true, false]) {
			const config = {
				format: 'americano' as const,
				players: roster(n).map((p, i) => ({ ...p, skill: (i % 10) + 1 })),
				courts,
				balanceByLevel
			};
			const booked = {
				...config,
				scoringMode: 'time' as const,
				pointsPerMatch: duration,
				bookingMinutes: horizon * duration + 1
			};
			const original = fixedSetupRounds(config);
			const rounds = fixedSetupRounds(booked);
			const fixtureIds = (draw: typeof rounds) =>
				draw
					.flatMap((r) =>
						r.matches.map((m) => JSON.stringify([m.team1, m.team2].map((t) => t.map((p) => p.id))))
					)
					.sort();
			expect(fixtureIds(rounds)).toEqual(fixtureIds(original));
			expect(rounds.length).toBeLessThanOrEqual(original.length);
			expect(fixedSetupRounds(booked)).toEqual(rounds);
			for (const round of rounds) {
				const active = round.matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id));
				expect(new Set(active).size).toBe(active.length);
				expect(round.matches.length).toBeLessThanOrEqual(courts);
			}
			const rows = bookingPlan(booked).bookedCounts;
			const games = rows.map((p) => p.min);
			expect(Math.max(...games) - Math.min(...games)).toBeLessThanOrEqual(1);
			expect(games.reduce((a, b) => a + b, 0)).toBe(horizon * courts * 4);
			expect(rounds.slice(0, horizon).map((r) => r.number)).toEqual(
				Array.from({ length: horizon }, (_, i) => i + 1)
			);
		}
	}
});

it('preserves a large booked draw without exhausting the call stack', () => {
	const setup = {
		format: 'americano' as const,
		players: roster(96),
		courts: 1,
		balanceByLevel: false,
		scoringMode: 'time' as const,
		pointsPerMatch: 1
	};
	const original = fixedSetupRounds(setup);
	const booked = fixedSetupRounds({ ...setup, bookingMinutes: 2000 });
	const fixtures = (draw: typeof booked) =>
		draw
			.flatMap((r) =>
				r.matches.map((m) =>
					JSON.stringify([m.team1, m.team2].map((team) => team.map((p) => p.id)))
				)
			)
			.sort();
	expect(fixtures(booked)).toEqual(fixtures(original));
	expect(booked.length).toBeLessThanOrEqual(original.length);
	expect(booked.map((round) => round.number)).toEqual(booked.map((_, i) => i + 1));
});

it('packs constrained divisions on their assigned courts, including the booking preview', () => {
	for (const [n, courts, waves] of [
		[8, 3, 10],
		[10, 2, 23],
		[8, 4, 7],
		[5, 2, 5]
	]) {
		const config = {
			format: 'division' as const,
			players: roster(n),
			courts,
			balanceByLevel: false,
			divisions: [{ id: 'A', name: 'A', order: 0, courts }]
		};
		expect(fixedSetupRounds(config)).toHaveLength(waves);
		expect(bookingPlan(config).rounds).toBe(waves + 2);
	}
});

it('blocks a stranded player independently of booking length while permitting rest rotations', () => {
	const state = {
		players: roster(5),
		format: 'mexicano' as const,
		courts: 1,
		balanceByLevel: false
	};
	const pairs = [
		{ id: 'a', player1Id: '0', player2Id: '1' },
		{ id: 'b', player1Id: '2', player2Id: '3' }
	];
	for (const bookingMinutes of [undefined, 1, 180]) {
		expect(setupStartError({ ...state, bookingMinutes, preferredPartners: pairs })).toContain(
			'No match available for Player 4'
		);
		expect(
			setupStartError({ ...state, bookingMinutes, preferredPartners: pairs.slice(0, 1) })
		).toBe('');
	}
	expect(setupStartError({ ...state, format: 'americano', preferredPartners: pairs })).toBe('');
	expect(setupStartError({ ...state, players: roster(3) })).toContain('At least 4');
	expect(setupStartError({ ...state, courts: 0 })).toContain('court');
	expect(setupStartError({ ...state, players: roster(2), format: 'team' })).toBe('');
});

it('uses actual appearances for match goals, including a booking too short for the first round', () => {
	for (const [format, n, courts] of [
		['americano', 13, 2],
		['team', 7, 2]
	] as const) {
		for (const minutes of [1, 60, 90, 180]) {
			const setup = {
				format,
				players: roster(n),
				courts,
				balanceByLevel: false,
				bookingMinutes: minutes
			};
			const preview = bookingPlan(setup);
			const draw = fixedSetupRounds(setup);
			const played = Array<number>(n).fill(0);
			const round = draw.find((r) => {
				r.matches.flatMap((m) => [...m.team1, ...m.team2]).forEach((p) => played[Number(p.id)]++);
				return played.every((number) => number >= 3);
			})!.number;
			const feedback = matchGoalFeedback(preview, 3);
			expect(feedback).toContain('by round ' + round + '.');
			if (round > preview.fitting)
				expect(feedback).toContain(round - preview.fitting + ' more round');
			else expect(feedback).toContain('Fits within the booking');
			expect(setupStartError(setup)).toBe('');
		}
	}
});

it('accounts for division warm-up and both semifinal waves before guaranteeing four games', () => {
	const config = {
		format: 'division' as const,
		players: roster(4),
		courts: 1,
		balanceByLevel: false,
		divisions: [{ id: 'A', name: 'A', order: 0, courts: 1 }]
	};
	for (const [minutes, fitting, additional] of [
		[123, 7, 1],
		[124, 8, 0]
	]) {
		const preview = bookingPlan({ ...config, bookingMinutes: minutes });
		expect(preview.fitting).toBe(fitting);
		expect(preview.bookedCounts.every((p) => p.min === 4 - additional)).toBe(true);
		expect(matchGoalFeedback(preview, 4)).toContain(additional ? '1 more round' : 'Fits within');
		expect(matchGoalFeedback(preview, 5)).toContain('guarantees 4 matches per team');
	}
});
it('counts the first actual bracket appearance for entrants with byes', () => {
	const cfg = { format: 'bracket' as const, players: roster(5), courts: 1, balanceByLevel: false };
	const preview = bookingPlan({ ...cfg, bookingMinutes: 15 });
	expect(preview.bookedCounts.map((p) => p.min).sort()).toEqual([0, 0, 0, 1, 1]);
	expect(matchGoalFeedback(preview, 1)).toContain('by round 3');
	expect(matchGoalFeedback(preview, 2)).toContain('guarantees 1 match');
});
it('labels dynamic goals as estimates and respects fixed pairs and missing timing', () => {
	const cfg = {
		format: 'mexicano' as const,
		players: roster(5),
		courts: 1,
		balanceByLevel: false,
		preferredPartners: [{ id: 'a', player1Id: '0', player2Id: '1' }]
	};
	expect(matchGoalFeedback(bookingPlan({ ...cfg, bookingMinutes: 180 }), 9)).toContain(
		'falls short'
	);
	expect(matchGoalFeedback(bookingPlan({ ...cfg, bookingMinutes: 180 }), 8)).toContain('expected');
	expect(
		matchGoalFeedback(bookingPlan({ ...cfg, bookingMinutes: 180, matchDuration: null }), 1)
	).toContain('Enter the booking');
	expect(matchGoalFeedback(bookingPlan(cfg), 0)).toBe('');
});
