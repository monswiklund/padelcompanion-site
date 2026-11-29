import { describe, expect, it, vi } from 'vitest';
import { saveToHistory } from '../history/repository';
import {
	generateBracket,
	updateBracketResult,
	resolveBracketByes,
	type Bracket
} from '../bracket/bracketGeneration';
import {
	qualificationTies,
	validQualifierChoices,
	generateSemifinals,
	generateFinals,
	generateNextDivisionPlayoffRound
} from '../scoring/playoffGenerator';
import { validateRoundScores } from '../scoring/scoreValidation';
import type { Round, TournamentState } from '../core/state';

function teams(count: number) {
	return Array.from({ length: count }, (_, index) => ({
		id: String(index + 1),
		name: `Team ${index + 1}`
	}));
}

function finishBracket(initial: Bracket) {
	let bracket = initial;
	let scored = 0;
	for (const match of initial.matches) {
		const current = bracket.matches.find((candidate) => candidate.id === match.id)!;
		if (!current.completed && current.team1Id && current.team2Id) {
			bracket = updateBracketResult(bracket, match.id, 6, 4);
			scored++;
		}
	}
	return { bracket, scored };
}

function divisionState(courts: number[], counts = courts.map(() => 4)): TournamentState {
	const divisions = courts.map((courtCount, index) => ({
		id: `div-${index}`,
		name: String.fromCharCode(65 + index),
		courts: courtCount,
		order: index
	}));
	const players = divisions.flatMap((division, index) =>
		teams(counts[index]).map((team, rank) => ({
			...team,
			id: `${index}-${team.id}`,
			divisionId: division.id,
			division: division.name,
			matchPoints: 20 - rank
		}))
	);
	return {
		format: 'division',
		players,
		divisions,
		leaderboard: [...players],
		schedule: [],
		tiebreaker: 'difference',
		divisionCourts: 2
	} as unknown as TournamentState;
}

const validation = { scoringMode: 'total', pointsPerMatch: 24 } as const;

describe('elimination bracket progression', () => {
	for (let count = 4; count <= 32; count++) {
		it(`finishes ${count} entrants and can correct an early result`, () => {
			const initial = generateBracket(teams(count));
			const { bracket, scored } = finishBracket(initial);
			expect(scored).toBe(count - 1);
			expect(bracket.matches.at(-1)).toMatchObject({ completed: true, winnerId: '1' });
			const first = bracket.matches.find((match) => match.team1Id === '1' && !match.isBye)!;
			const corrected = updateBracketResult(bracket, first.id, 3, 6);
			expect(corrected.matches.at(-1)?.completed).toBe(false);
			expect(finishBracket(corrected).bracket.matches.at(-1)?.winnerId).toBe(first.team2Id);
			expect(initial.matches.find((match) => match.id === first.id)?.score1).toBeNull();
			expect(
				initial.matches
					.filter((match) => match.round === 1)
					.every((match) => match.team1Id != null || match.team2Id != null)
			).toBe(true);
			expect(
				initial.matches.filter((match) => match.round > 1).every((match) => !match.isBye)
			).toBe(true);
			expect(
				initial.matches
					.filter((match) => match.round === 1)
					.flatMap((match) => [match.team1Id, match.team2Id])
					.filter((id) => id != null)
			).toEqual(teams(count).map((team) => team.id));
		});
	}
	it('recovers already-scored legacy brackets with unresolved empty branches', () => {
		let bracket = generateBracket(teams(8));
		bracket.teams = teams(6);
		for (const match of bracket.matches.filter((match) => match.round === 1)) {
			if (Number(match.team1Id) > 6) {
				match.team1Id = null;
				match.team1Name = 'BYE';
			}
			if (Number(match.team2Id) > 6) {
				match.team2Id = null;
				match.team2Name = 'BYE';
			}
		}
		for (const match of bracket.matches.filter(
			(match) => match.round === 1 && match.team1Id && match.team2Id
		)) {
			bracket = updateBracketResult(bracket, match.id, 6, 4);
		}
		const legacy = JSON.parse(JSON.stringify(bracket)) as Bracket;
		const empty = legacy.matches.find(
			(match) => match.round === 1 && !match.team1Id && !match.team2Id
		)!;
		empty.completed = false;
		const blocked = legacy.matches.find((match) => match.prevMatch2Id === empty.id)!;
		blocked.completed = false;
		blocked.winnerId = null;
		blocked.isBye = false;
		const final = legacy.matches.at(-1)!;
		final.team2Id = null;
		final.team2Name = null;
		const repaired = resolveBracketByes(legacy);
		expect(repaired.matches.at(-1)?.team2Id).toBe('5');
		expect(finishBracket(repaired).bracket.matches.at(-1)?.completed).toBe(true);
		expect(legacy.matches.at(-1)?.team2Id).toBeNull();
		expect(resolveBracketByes(repaired)).toEqual(repaired);
	});
	it('advances legacy numeric IDs including zero through byes and scored matches', () => {
		let bracket = generateBracket(teams(5).map((team, index) => ({ ...team, id: index })));
		expect(bracket.matches.find((match) => match.id === 1)?.team1Id).toBe(0);
		expect(
			bracket.matches.find((match) => match.round === 2 && match.position === 0)?.team1Id
		).toBe(0);
		for (const match of bracket.matches) {
			const live = bracket.matches.find((candidate) => candidate.id === match.id)!;
			if (!live.completed && live.team1Id != null && live.team2Id != null) {
				bracket = updateBracketResult(bracket, match.id, 6, 4);
			}
		}
		expect(bracket.matches.at(-1)?.winnerId).toBe(0);
		expect(bracket.matches.at(-1)?.completed).toBe(true);
	});

	it('never drops entrants when assigned sides have different sizes', () => {
		const entrants = teams(7).map((team, index) => ({
			...team,
			side: index < 6 ? ('A' as const) : ('B' as const)
		}));
		const bracket = generateBracket(entrants);
		expect(
			bracket.matches
				.filter((match) => match.round === 1)
				.flatMap((match) => [match.team1Id, match.team2Id])
				.filter((id) => id != null)
		).toEqual(entrants.map((team) => team.id));
		expect(finishBracket(bracket).scored).toBe(6);
	});
	it('treats numeric zero in the second participant slot as a real entrant', () => {
		const entrants = [1, 0, 2, 3].map((id) => ({ id, name: `Team ${id}` }));
		const bracket = generateBracket(entrants);
		expect(bracket.matches[0].completed).toBe(false);
		const updated = updateBracketResult(bracket, 1, 4, 6);
		expect(updated.matches.at(-1)?.team1Id).toBe(0);
		expect(updated.matches.at(-1)?.completed).toBe(false);
	});
	it('preserves the entered match order for a full bracket, including side labels', () => {
		const entrants = teams(8).map((team, index) => ({
			...team,
			side: index % 2 ? ('B' as const) : ('A' as const)
		}));
		const bracket = generateBracket(entrants);
		expect(
			bracket.matches
				.filter((match) => match.round === 1)
				.flatMap((match) => [match.team1Id, match.team2Id])
		).toEqual(entrants.map((team) => team.id));
	});
});

describe('division playoffs', () => {
	it('uses allocated courts in division order for the first semifinal wave', () => {
		const state = divisionState([1, 3, 2]);
		const round = generateSemifinals(state);
		expect(round.matches.map((match) => match.court)).toEqual([1, 2, 3, 5, 6]);
		expect(round.byes.map((player) => player.id)).toEqual(['0-2', '0-3']);
		expect(validateRoundScores(round, { ...validation, requireScores: false })).toEqual([]);
	});

	it('requires a winner in semifinal and final rounds while permitting league ties', () => {
		const round = {
			number: 1,
			matches: [
				{ court: 1, team1: teams(1), team2: [{ id: '2', name: 'Two' }], score1: 12, score2: 12 }
			],
			byes: []
		};
		expect(validateRoundScores(round, validation)).toEqual([]);
		for (const name of ['Semifinal', 'Final']) {
			expect(validateRoundScores({ ...round, name }, validation)).toContain(
				'Match 1: elimination matches require a winner'
			);
		}
	});

	it('does not pick a default winner from missing or tied semifinal scores', () => {
		const semifinal = generateSemifinals(divisionState([2]));
		const tied = {
			...semifinal,
			matches: semifinal.matches.map((match) => ({ ...match, score1: 12, score2: 12 }))
		};
		expect(generateFinals(semifinal).matches).toEqual([]);
		expect(generateFinals(tied).matches).toEqual([]);
	});
	for (const courts of [[1], [2], [3], [1, 1], [2, 1], [1, 3, 2], [3, 1, 2, 1]]) {
		it(`finishes all division playoffs on courts ${courts.join('/')} across persisted rounds`, () => {
			let state = divisionState(
				courts,
				courts.map((_, index) => 4 + index)
			);
			state.schedule = [{ number: 7, matches: [], byes: [], completed: true }];
			const finalists = new Map<string, Set<string>>();
			let offset = 0;
			const allowed = courts.map((count) => {
				const slots = Array.from({ length: count }, (_, index) => offset + index + 1);
				offset += count;
				return slots;
			});
			let next = generateNextDivisionPlayoffRound(state);
			let playoffCount = 0;
			while (next && playoffCount < 4) {
				expect(next.number).toBe(8 + playoffCount);
				expect(validateRoundScores(next, { ...validation, requireScores: false })).toEqual([]);
				expect(next.byes.length + next.matches.length * 2).toBe(state.players.length);
				for (const match of next.matches) {
					const division = match.team1[0].divisionId!;
					const divisionIndex = state.divisions.findIndex((entry) => entry.id === division);
					expect(allowed[divisionIndex]).toContain(match.court);
					expect(match.team2[0].divisionId).toBe(division);
					if (next.name === 'Semifinal') {
						const winners = finalists.get(division) ?? new Set<string>();
						winners.add(String(match.team1[0].id));
						finalists.set(division, winners);
					} else {
						expect(new Set([String(match.team1[0].id), String(match.team2[0].id)])).toEqual(
							finalists.get(division)
						);
					}
					match.score1 = 14;
					match.score2 = 10;
				}
				next.completed = true;
				state.schedule.push(next);
				state = JSON.parse(JSON.stringify(state));
				playoffCount++;
				next = generateNextDivisionPlayoffRound(state);
			}
			expect(playoffCount).toBe(courts.includes(1) ? 3 : 2);
			expect(state.schedule.at(-1)?.name).toBe('Final');
			expect(state.schedule.at(-1)?.matches).toHaveLength(courts.length);
			expect(next).toBeNull();
		});
	}

	it('groups legacy semifinals by division instead of adjacent match positions', () => {
		const state = divisionState([1, 3]);
		const oldMatches = state.divisions.flatMap((division) => {
			const entrants = state.players.filter((player) => player.divisionId === division.id);
			return [
				[entrants[0], entrants[3]],
				[entrants[1], entrants[2]]
			].map(([one, two]) => ({ court: 1, team1: [one], team2: [two], score1: 14, score2: 10 }));
		});
		const order = [oldMatches[0], oldMatches[2], oldMatches[1], oldMatches[3]];
		state.schedule = [{ number: 10, name: 'Semifinal', matches: order, byes: [], completed: true }];
		const final = generateNextDivisionPlayoffRound(state)!;
		expect(final.name).toBe('Final');
		expect(final.number).toBe(11);
		expect(
			final.matches.map((match) => [match.court, match.team1[0].id, match.team2[0].id])
		).toEqual([
			[1, '0-1', '0-2'],
			[2, '1-1', '1-2']
		]);
	});

	it('maps legacy division labels and unassigned players to the default division', () => {
		const state = divisionState([2]);
		state.divisions = [];
		state.players.forEach((player) => {
			delete player.divisionId;
			delete player.division;
		});
		expect(generateSemifinals(state).matches).toHaveLength(2);
		state.players.forEach((player) => {
			player.division = 'Veterans';
		});
		expect(generateSemifinals(state).matches).toHaveLength(2);
	});
	it('leaves two- and three-team divisions with their league result only', () => {
		for (const count of [2, 3]) {
			const state = divisionState([1, 2], [count, count]);
			expect(generateNextDivisionPlayoffRound(state)).toBeNull();
			expect(generateSemifinals(state).matches).toEqual([]);
		}
	});

	it('keeps league-only divisions idle while larger uneven divisions finish playoffs', () => {
		const state = divisionState([1, 2, 1, 3], [2, 3, 5, 8]);
		const first = generateNextDivisionPlayoffRound(state)!;
		expect(first.matches.map((match) => match.court)).toEqual([4, 5, 6]);
		expect(first.byes.length).toBe(12);
		first.matches.forEach((match) => {
			match.score1 = 14;
			match.score2 = 10;
		});
		state.schedule.push({ ...first, completed: true });
		const second = generateNextDivisionPlayoffRound(state)!;
		expect(second.matches.map((match) => match.court)).toEqual([4]);
		second.matches.forEach((match) => {
			match.score1 = 14;
			match.score2 = 10;
		});
		state.schedule.push({ ...second, completed: true });
		const final = generateNextDivisionPlayoffRound(state)!;
		expect(final.matches.map((match) => match.court)).toEqual([4, 5]);
		expect(final.byes.length).toBe(14);
	});

	it('preserves numeric participant IDs when recovering saved semifinal waves', () => {
		const state = divisionState([1]);
		state.players.forEach((player, index) => {
			player.id = index;
		});
		state.leaderboard = [...state.players];
		for (let index = 0; index < 2; index++) {
			const next = generateNextDivisionPlayoffRound(state)!;
			next.matches.forEach((match) => {
				match.score1 = 14;
				match.score2 = 10;
			});
			state.schedule.push({ ...next, completed: true });
		}
		const final = generateNextDivisionPlayoffRound(JSON.parse(JSON.stringify(state)))!;
		expect(final.matches[0].team1[0].id).toBe(0);
		expect(final.matches[0].team2[0].id).toBe(1);
	});
	it('flags a legacy final made from a tied semifinal without changing saved scores', () => {
		const state = divisionState([2]);
		const semifinal = generateSemifinals(state);
		semifinal.matches[0].score1 = 12;
		semifinal.matches[0].score2 = 12;
		semifinal.matches[1].score1 = 14;
		semifinal.matches[1].score2 = 10;
		const final: Round = {
			number: 8,
			name: 'Final',
			completed: true,
			byes: [],
			matches: [
				{
					court: 1,
					team1: semifinal.matches[0].team2,
					team2: semifinal.matches[1].team1,
					score1: 14,
					score2: 10
				}
			]
		};
		state.schedule = [{ ...semifinal, completed: true }, final];
		const saved = JSON.stringify(state.schedule);
		const values = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => values.set(key, value)
		});
		try {
			expect(saveToHistory(state).summary.winner).toBe('Semifinal needs correction');
			expect(JSON.stringify(state.schedule)).toBe(saved);
			state.schedule = [final];
			expect(saveToHistory(state).summary.winner).toBe(final.matches[0].team1[0].name);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

it('lets the organizer resolve simultaneous cutoff ties and retains the choice across semifinal waves', () => {
	const state = divisionState([1, 2], [5, 6]);
	state.tiebreaker = 'shared';
	for (const division of state.divisions!) {
		const members = state.leaderboard.filter((p) => p.divisionId === division.id);
		members.slice(2).forEach((p) => {
			p.matchPoints = 10;
		});
	}
	const ties = qualificationTies(state);
	expect(ties.map((t) => t.places)).toEqual([2, 2]);
	expect(generateNextDivisionPlayoffRound(state)).toBeNull();
	const choices = ties.flatMap((t) => t.teams.slice(-2).map((p) => p.id));
	expect(validQualifierChoices(ties, choices.slice(1))).toBe(false);
	expect(validQualifierChoices(ties, [choices[0], ...choices.slice(0, -1)])).toBe(false);
	expect(validQualifierChoices(ties, choices)).toBe(true);
	const first = generateNextDivisionPlayoffRound(state, choices)!;
	expect(first.qualifierChoices).toEqual(choices);
	const finish = (r: Round) => ({
		...r,
		completed: true,
		matches: r.matches.map((m) => ({ ...m, score1: 14, score2: 10 }))
	});
	state.schedule.push(finish(first));
	const second = generateNextDivisionPlayoffRound(JSON.parse(JSON.stringify(state)))!;
	expect(second.name).toBe('Semifinal');
	const entrants = [...first.matches, ...second.matches].flatMap((m) => [
		m.team1[0].id,
		m.team2[0].id
	]);
	for (const team of ties.flatMap((t) => t.teams))
		expect(entrants.includes(team.id)).toBe(choices.includes(team.id));
	state.schedule.push(finish(second));
	const final = generateNextDivisionPlayoffRound(state)!;
	expect(final.matches).toHaveLength(2);
	state.schedule.push(finish(final));
	expect(generateNextDivisionPlayoffRound(state)).toBeNull();
});
