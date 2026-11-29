import { describe, expect, it } from 'vitest';
import { generateAmericanoSchedule, generateTeamSchedule } from '../scoring/americanoCore';
import type { Round } from '../scoring/americanoCore';

function players(count: number) {
	return Array.from({ length: count }, (_, id) => ({ id, name: `Player ${id + 1}` }));
}

function exposure(schedule: Round[], count: number) {
	const played = Array<number>(count).fill(0);
	const partners = Array.from({ length: count }, () => Array<number>(count).fill(0));
	const opponents = Array.from({ length: count }, () => Array<number>(count).fill(0));
	for (const round of schedule) {
		for (const match of round.matches) {
			for (const [team, other] of [
				[match.team1, match.team2],
				[match.team2, match.team1]
			]) {
				for (const player of team) {
					played[Number(player.id)]++;
					for (const partner of team) {
						if (partner !== player) partners[Number(player.id)][Number(partner.id)]++;
					}
					for (const opponent of other) opponents[Number(player.id)][Number(opponent.id)]++;
				}
			}
		}
	}
	return { played, partners, opponents };
}

describe('Americano schedule fairness', () => {
	it('retains the complete team round robin with one court', () => {
		const schedule = generateTeamSchedule({ players: players(8), courts: 1 });
		const { played, opponents } = exposure(schedule, 8);
		expect(schedule).toHaveLength(28);
		expect(played).toEqual(Array(8).fill(7));
		for (let player = 0; player < 8; player++) {
			for (let other = 0; other < 8; other++) {
				expect(opponents[player][other]).toBe(player === other ? 0 : 1);
			}
		}
	});

	it.each([1, 2])(
		'gives eight players each partner once and each opponent twice on %i courts',
		(courts) => {
			const schedule = generateAmericanoSchedule({ players: players(8), courts });
			const { played, partners, opponents } = exposure(schedule, 8);
			expect(schedule).toHaveLength(14 / courts);
			expect(played).toEqual(Array(8).fill(7));
			for (let player = 0; player < 8; player++) {
				for (let other = 0; other < 8; other++) {
					expect(partners[player][other]).toBe(player === other ? 0 : 1);
					expect(opponents[player][other]).toBe(player === other ? 0 : 2);
				}
			}
		}
	);

	it('gives six players equal match counts and all partners', () => {
		const schedule = generateAmericanoSchedule({ players: players(6), courts: 1 });
		const { played, partners } = exposure(schedule, 6);
		expect(played).toEqual(Array(6).fill(6));
		for (let player = 0; player < 6; player++) {
			expect(partners[player].filter((count) => count > 0)).toHaveLength(5);
		}
	});
});

it.each([24, 31])('spreads rests with %i players sharing one court', (count) => {
	const schedule = generateAmericanoSchedule({ players: players(count), courts: 1 });
	const idle = Array<number>(count).fill(0);
	let longestIdle = 0;
	for (const round of schedule) {
		const active = new Set(
			round.matches.flatMap((match) => [...match.team1, ...match.team2]).map((player) => player.id)
		);
		for (let player = 0; player < count; player++) {
			idle[player] = active.has(player) ? 0 : idle[player] + 1;
			longestIdle = Math.max(longestIdle, idle[player]);
		}
	}
	// Allow two complete court rotations, including waits at either end.
	expect(longestIdle).toBeLessThanOrEqual(2 * Math.ceil(count / 4));
});

function expectValidRounds(schedule: Round[], count: number, courts: number, teamSize: number) {
	for (const [index, round] of schedule.entries()) {
		expect(round.number).toBe(index + 1);
		expect(round.matches.length).toBeGreaterThan(0);
		expect(round.matches.length).toBeLessThanOrEqual(courts);
		expect(round.matches.map((match) => match.court)).toEqual(
			Array.from({ length: round.matches.length }, (_, i) => i + 1)
		);
		const active = round.matches.flatMap((match) => {
			expect(match.team1).toHaveLength(teamSize);
			expect(match.team2).toHaveLength(teamSize);
			return [...match.team1, ...match.team2].map((player) => player.id);
		});
		expect(new Set(active).size).toBe(active.length);
		expect(active.every((id) => typeof id === 'number' && id >= 0 && id < count)).toBe(true);
		expect(round.byes.map((player) => player.id)).toEqual(
			Array.from({ length: count }, (_, id) => id).filter((id) => !active.includes(id))
		);
	}
}

function longestRest(schedule: Round[], count: number) {
	const idle = Array<number>(count).fill(0);
	let longest = 0;
	for (const round of schedule) {
		const resting = new Set(round.byes.map((player) => player.id));
		for (let player = 0; player < count; player++) {
			idle[player] = resting.has(player) ? idle[player] + 1 : 0;
			longest = Math.max(longest, idle[player]);
		}
	}
	return longest;
}

describe('individual Americano roster and court matrix', () => {
	it.each(Array.from({ length: 29 }, (_, i) => i + 4))(
		'balances all %i players across every usable court count',
		(count) => {
			// Equal games require n * games to be divisible by four. These are the
			// smallest counts >= n - 1, so everyone can partner every other player.
			const games = count - 1 + (count % 4 === 2 ? 1 : count % 4 === 3 ? 2 : 0);
			for (let courts = 1; courts <= Math.floor(count / 4); courts++) {
				const schedule = generateAmericanoSchedule({ players: players(count), courts });
				expectValidRounds(schedule, count, courts, 2);
				const { played, partners, opponents } = exposure(schedule, count);
				expect(played).toEqual(Array(count).fill(games));
				for (let player = 0; player < count; player++) {
					for (let other = 0; other < count; other++) {
						if (player === other) {
							expect(partners[player][other]).toBe(0);
							expect(opponents[player][other]).toBe(0);
							continue;
						}
						expect(partners[player][other]).toBeGreaterThanOrEqual(1);
						expect(partners[player][other]).toBeLessThanOrEqual(count % 4 < 2 ? 1 : 2);
						// Opponents are optimized, rather than promised exact equality
						// for arbitrary rosters. Nobody should be omitted or dominate.
						expect(opponents[player][other]).toBeGreaterThanOrEqual(1);
						expect(opponents[player][other]).toBeLessThanOrEqual(4);
					}
				}
				// Keep waits within two court rotations in this supported matrix.
				expect(longestRest(schedule, count)).toBeLessThanOrEqual(
					2 * Math.ceil(count / (4 * courts))
				);
				const capacityMinimum = Math.ceil((count * games) / (4 * courts));
				// Allow modest packing overhead for games that share players.
				expect(schedule.length).toBeLessThanOrEqual(Math.ceil(capacityMinimum * 1.15));
			}
		}
	);
});

describe('Team Americano roster and court matrix', () => {
	it.each(Array.from({ length: 31 }, (_, i) => i + 2))(
		'preserves all meetings for %i teams across every usable court count',
		(count) => {
			for (let courts = 1; courts <= Math.floor(count / 2); courts++) {
				const schedule = generateTeamSchedule({ players: players(count), courts });
				expectValidRounds(schedule, count, courts, 1);
				const { played, opponents } = exposure(schedule, count);
				expect(played).toEqual(Array(count).fill(count - 1));
				for (let player = 0; player < count; player++) {
					for (let other = 0; other < count; other++) {
						expect(opponents[player][other]).toBe(player === other ? 0 : 1);
					}
				}
				expect(longestRest(schedule, count)).toBeLessThanOrEqual(
					2 * Math.ceil(count / (2 * courts))
				);
			}
		}
	);
});

it.each([64, 128])('retains complete cycles for a larger %i-entry roster', (count) => {
	for (const generate of [generateAmericanoSchedule, generateTeamSchedule]) {
		const schedule = generate({ players: players(count), courts: 1 });
		expectValidRounds(schedule, count, 1, generate === generateAmericanoSchedule ? 2 : 1);
		const { played, partners, opponents } = exposure(schedule, count);
		expect(played).toEqual(Array(count).fill(count - 1));
		const meetings = generate === generateAmericanoSchedule ? partners : opponents;
		for (let player = 0; player < count; player++) {
			for (let other = 0; other < count; other++) {
				expect(meetings[player][other]).toBe(player === other ? 0 : 1);
			}
		}
	}
});

it('preserves caller data and treats only explicit bye placeholders as absent', () => {
	const roster = players(7).map((player, index) => ({
		...player,
		id: index === 0 ? -1 : String(player.id)
	}));
	const placeholder = { id: 'placeholder', name: 'BYE', isBye: true };
	const input = [...roster, placeholder];
	const snapshot = structuredClone(input);
	input.forEach(Object.freeze);
	Object.freeze(input);
	for (const generate of [generateAmericanoSchedule, generateTeamSchedule]) {
		const schedule = generate({ players: input, courts: 99 });
		expect(schedule.length).toBeGreaterThan(0);
		for (const round of schedule) {
			const present = [
				...round.matches.flatMap((match) => [...match.team1, ...match.team2]),
				...round.byes
			];
			expect(present).toHaveLength(7);
			expect(present).not.toContain(placeholder);
			for (const player of present) expect(roster).toContain(player);
		}
		expect(input).toEqual(snapshot);
	}
});

it('returns no rounds when there are too few entries or no usable courts', () => {
	for (const courts of [0, -1, Number.NaN]) {
		expect(generateAmericanoSchedule({ players: players(8), courts })).toEqual([]);
		expect(generateTeamSchedule({ players: players(8), courts })).toEqual([]);
	}
	for (let count = 0; count < 4; count++) {
		expect(generateAmericanoSchedule({ players: players(count), courts: 1 })).toEqual([]);
	}
	for (let count = 0; count < 2; count++) {
		expect(generateTeamSchedule({ players: players(count), courts: 1 })).toEqual([]);
	}
});

function strengthGaps(schedule: Round[]) {
	const gaps = schedule.flatMap((round) =>
		round.matches.map(({ team1, team2 }) => {
			const strength = (team: typeof team1) =>
				team.reduce((sum, player) => sum + (player.skill ?? 5), 0);
			return Math.abs(strength(team1) - strength(team2));
		})
	);
	return { total: gaps.reduce((sum, gap) => sum + gap, 0), worst: Math.max(...gaps) };
}

describe('optional skill balancing', () => {
	it.each(Array.from({ length: 29 }, (_, i) => i + 4))(
		'keeps partnerships and equal play for %i mixed-level players',
		(count) => {
			const roster = players(count).map((p) => ({ ...p, skill: 1 + ((7 * p.id + 1) % 10) }));
			for (let courts = 1; courts <= Math.floor(count / 4); courts++) {
				const original = generateAmericanoSchedule({ players: roster, courts });
				const balanced = generateAmericanoSchedule({
					players: roster,
					courts,
					balanceByLevel: true
				});
				expectValidRounds(balanced, count, courts, 2);
				expect(balanced).toHaveLength(original.length);
				const before = exposure(original, count);
				const after = exposure(balanced, count);
				expect(after.played).toEqual(before.played);
				expect(after.partners).toEqual(before.partners);
				expect(
					after.opponents.every((row, i) => row.every((v, j) => i === j || (v >= 1 && v <= 4)))
				).toBe(true);
				expect(longestRest(balanced, count)).toBeLessThanOrEqual(
					2 * Math.ceil(count / (4 * courts))
				);
				const a = strengthGaps(original),
					b = strengthGaps(balanced);
				expect(b.total).toBeLessThanOrEqual(a.total);
				expect(b.worst).toBeLessThanOrEqual(a.worst);
			}
		}
	);
	it.each(
		[
			[7, 3, 4, 8, 2, 6, 9, 5],
			[1, 1, 1, 1, 9, 9, 9, 9]
		].map((skills) => ({ skills }))
	)('reduces the average skill gap for $skills', ({ skills }) => {
		const config = { players: players(8).map((p) => ({ ...p, skill: skills[p.id] })), courts: 2 };
		const baseline = generateAmericanoSchedule(config);
		const balanced = generateAmericanoSchedule({ ...config, balanceByLevel: true });
		expect(strengthGaps(balanced).total).toBeLessThan(strengthGaps(baseline).total);
		expect(generateAmericanoSchedule({ ...config, balanceByLevel: false })).toEqual(baseline);
	});
	it('preserves the standard draw for unrated, invalid and equal levels', () => {
		for (const skills of [Array(8).fill(7), [undefined, 0, -1, Infinity, 7.7, 11, NaN, 5]]) {
			const config = { players: players(8).map((p) => ({ ...p, skill: skills[p.id] })), courts: 2 };
			expect(generateAmericanoSchedule({ ...config, balanceByLevel: true })).toEqual(
				generateAmericanoSchedule(config)
			);
		}
	});
});

describe('short bookings that require moving individual fixtures', () => {
	it.each([
		[16, 3, 9],
		[18, 1, 9],
		[18, 3, 3],
		[18, 3, 6],
		[18, 3, 9],
		[19, 3, 3],
		[21, 3, 9],
		[21, 4, 6],
		[21, 4, 9],
		[22, 3, 9],
		[23, 1, 6],
		[23, 2, 3],
		[23, 2, 6],
		[23, 2, 9],
		[23, 3, 6],
		[23, 4, 6],
		[24, 4, 3],
		[24, 4, 9],
		[24, 5, 6]
	])(
		'balances %i players on %i courts in %i rounds without changing matches',
		(count, courts, bookedRounds) => {
			const roster = players(count).map((p) => ({ ...p, skill: ((7 * p.id) % 10) + 1 }));
			const fixtures = (draw: Round[]) =>
				draw
					.flatMap((r) =>
						r.matches.map((m) =>
							JSON.stringify([m.team1, m.team2].map((team) => team.map((p) => p.id)))
						)
					)
					.sort();
			for (const balanceByLevel of [false, true]) {
				const config = { players: roster, courts, balanceByLevel };
				const full = generateAmericanoSchedule(config);
				const schedule = generateAmericanoSchedule({ ...config, bookedRounds });
				expectValidRounds(schedule, count, courts, 2);
				expect(fixtures(schedule)).toEqual(fixtures(full));
				expect(schedule.length).toBeLessThanOrEqual(full.length);
				const booked = schedule.slice(0, bookedRounds);
				expect(booked.every((r) => r.matches.length === courts)).toBe(true);
				const { played } = exposure(booked, count);
				expect(Math.max(...played) - Math.min(...played)).toBeLessThanOrEqual(1);
			}
		}
	);
});
