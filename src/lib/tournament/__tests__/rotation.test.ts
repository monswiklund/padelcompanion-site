import { describe, expect, it, vi } from 'vitest';
import {
	generateWinnersCourt,
	recordCourtResult,
	queueLatePlayer,
	advanceRound
} from '../winnersCourt/winnersCourtCore';
import { generateDivisionSchedule, divisionRosterError } from '../scoring/divisionGenerator';
import { generateAmericanoSchedule, generateTeamSchedule } from '../scoring/americanoCore';
import { scheduleAfterRest } from '../scoring/manualRest';
import type { Round } from '$lib/stores/tournament.svelte';

const roster = (n: number) =>
	Array.from({ length: n }, (_, i) => ({
		id: String(i),
		name: String(i),
		side: null
	}));

describe('Winners Court rotation', () => {
	for (const twist of [true, false]) {
		it(`keeps every participant within one match of everyone else (split: ${twist})`, () => {
			for (let n = 4; n <= 32; n++) {
				for (const courts of new Set([1, Math.floor(n / 4)])) {
					const players = roster(n);
					let state = generateWinnersCourt(players, {
						courtsPerPool: { A: courts },
						poolCount: 1,
						twist
					});
					const count = new Map(players.map((p) => [p.id, 0]));
					for (let round = 0; round < 2 * n; round++) {
						const side = state.sides.A;
						const playing = side.courts.flatMap((c) => [...c.team1, ...c.team2]);
						expect(new Set([...playing, ...side.queue].map((p) => p.id)).size).toBe(n);
						expect(playing.length + side.queue.length).toBe(n);
						expect(playing).toHaveLength(courts * 4);
						for (const p of playing) count.set(p.id, count.get(p.id)! + 1);
						expect(Math.max(...count.values()) - Math.min(...count.values())).toBeLessThanOrEqual(
							1
						);
						for (const c of side.courts) state = recordCourtResult(state, 'A', c.id - 1, 1);
						const next = advanceRound(state, 'A');
						if ('error' in next) throw Error(next.error);
						state = next;
					}
				}
			}
		});
	}
	it('rotates all three possible partnerships on a single court with split enabled', () => {
		let state = generateWinnersCourt(roster(4), {
			courtsPerPool: { A: 1 },
			poolCount: 1,
			twist: true
		});
		const pairs = new Set<string>();
		for (let i = 0; i < 3; i++) {
			const { team1, team2 } = state.sides.A.courts[0];
			for (const team of [team1, team2])
				pairs.add(
					team
						.map((p) => p.id)
						.sort()
						.join('/')
				);
			const next = advanceRound(recordCourtResult(state, 'A', 0, 1), 'A');
			if ('error' in next) throw Error(next.error);
			state = next;
		}
		expect(pairs.size).toBe(6);
	});
});

it('defers all fixtures involving a resting team without dropping or repeating any fixture', () => {
	const players = roster(8);
	const schedule = generateTeamSchedule({ players, courts: 2 }) as Round[];
	const next = scheduleAfterRest(schedule, 1, players, 2, ['2', '3'])!;
	const fixtures = (rounds: Round[]) =>
		rounds
			.flatMap((r) => r.matches.map((m) => [m.team1[0].id, m.team2[0].id].sort().join('/')))
			.sort();
	expect(next[0]).toBe(schedule[0]);
	expect(fixtures(next)).toEqual(fixtures(schedule));
	expect(next[1].byes?.map((p) => p.id)).toEqual(expect.arrayContaining(['2', '3']));
	expect(next.map((r) => r.number)).toEqual(next.map((_, i) => i + 1));
	for (const r of next) {
		const ids = r.matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id));
		expect(new Set(ids).size).toBe(ids.length);
	}
	expect(
		scheduleAfterRest(
			schedule,
			1,
			players,
			2,
			players.map((p) => p.id)
		)
	).toBeNull();
});

it.each([
	['Team Americano', 5, generateTeamSchedule],
	['Americano', 9, generateAmericanoSchedule]
] as const)('fills both courts after a manual rest in %s', (_, count, generate) => {
	const players = roster(count);
	const schedule = generate({ players, courts: 2 }) as Round[];
	const revised = scheduleAfterRest(schedule, 1, players, 2, ['1'])!;
	const fixtures = (rounds: Round[]) =>
		rounds
			.flatMap((round) =>
				round.matches.map((match) =>
					[match.team1, match.team2]
						.map((team) =>
							team
								.map((player) => player.id)
								.sort()
								.join(',')
						)
						.sort()
						.join('/')
				)
			)
			.sort();

	expect(revised[0]).toBe(schedule[0]);
	expect(revised[1].matches).toHaveLength(2);
	expect(revised[1].byes?.map((player) => player.id)).toEqual(['1']);
	expect(revised).toHaveLength(schedule.length);
	expect(fixtures(revised)).toEqual(fixtures(schedule));
	for (const round of revised) {
		const playing = round.matches.flatMap((match) =>
			[...match.team1, ...match.team2].map((player) => player.id)
		);
		expect(new Set(playing).size).toBe(playing.length);
	}
});

it('bounds manual-rest search and preserves fixtures when a shared player prevents fuller rounds', () => {
	const players = roster(32);
	const rounds: Round[] = [];
	for (let first = 2; first < players.length; first++) {
		for (let second = first + 1; second < players.length; second++) {
			rounds.push({
				number: rounds.length + 1,
				matches: [
					{ court: 1, team1: players.slice(0, 2), team2: [players[first], players[second]] }
				],
				byes: players.filter(
					(player) => !['0', '1', String(first), String(second)].includes(player.id)
				)
			});
		}
	}
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	try {
		const revised = scheduleAfterRest(rounds, 0, players, 8, ['31'])!;
		expect(revised[0].matches).toHaveLength(1);
		expect(revised[0].byes?.some((player) => player.id === '31')).toBe(true);
		expect(revised.flatMap((round) => round.matches)).toHaveLength(rounds.length);
		expect(
			new Set(
				revised.flatMap((round) =>
					round.matches.map((match) => match.team2.map((player) => player.id).join('/'))
				)
			).size
		).toBe(rounds.length);
		expect(warn).toHaveBeenCalledWith(
			'Manual-rest court search reached its work limit',
			expect.objectContaining({ courts: 8, scheduledMatches: 1 })
		);
	} finally {
		warn.mockRestore();
	}
});

it('rotates new Winners Court entrants alongside incumbents after a long session', () => {
	const players = roster(8);
	let state = generateWinnersCourt(players.slice(0, 4), {
		courtsPerPool: { A: 1 },
		poolCount: 1,
		twist: true
	});
	function finishRound() {
		const next = advanceRound(recordCourtResult(state, 'A', 0, 1), 'A');
		if ('error' in next) throw Error(next.error);
		state = next;
	}
	for (let i = 0; i < 25; i++) finishRound();
	for (const player of players.slice(4)) queueLatePlayer(state.sides.A, player);
	finishRound();
	const newlyPlaying = state.sides.A.courts.flatMap((c) =>
		[...c.team1, ...c.team2].map((p) => p.id)
	);
	expect(newlyPlaying.sort()).toEqual(['4', '5', '6', '7']);
	finishRound();
	const returning = state.sides.A.courts.flatMap((c) => [...c.team1, ...c.team2].map((p) => p.id));
	expect(returning.sort()).toEqual(['0', '1', '2', '3']);
});

it('uses every division fixture once and accounts for everyone waiting in each court slot', () => {
	for (let n = 2; n <= 32; n++) {
		for (let c = 1; c <= Math.floor(n / 2); c++) {
			const divisions = [{ id: 'A', name: 'A', courts: c, order: 0 }];
			const players = roster(n).map((p) => ({ ...p, divisionId: 'A' }));
			const rounds = generateDivisionSchedule({ players, divisions });
			const opponents = new Set<string>();
			for (const round of rounds) {
				const present = [...round.byes];
				for (const match of round.matches) {
					present.push(...match.team1, ...match.team2);
					opponents.add([match.team1[0].id, match.team2[0].id].sort().join('/'));
				}
				expect(round.matches.length).toBeLessThanOrEqual(c);
				expect(present).toHaveLength(n);
				expect(new Set(present.map((p) => p.id)).size).toBe(n);
			}
			expect(opponents.size).toBe((n * (n - 1)) / 2);
			expect(rounds.reduce((sum, r) => sum + r.matches.length, 0)).toBe(opponents.size);
		}
	}
	const divisions = [{ id: 'A', name: 'A', courts: 1, order: 0 }];
	expect(divisionRosterError(roster(1), divisions)).toBeTruthy();
	expect(divisionRosterError(roster(2), divisions)).toBe('');
});
