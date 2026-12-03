import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createDefaultState,
	tournament,
	type Match,
	type Round
} from '$lib/stores/tournament.svelte';
import { calculateUpdatedLeaderboard, rankedStandings } from '../scoring/playerStats';
import { generateTeamSchedule } from '../scoring/americanoCore';

function start(format: 'americano' | 'team' | 'division') {
	const players = Array.from({ length: format === 'americano' ? 8 : 4 }, (_, i) => ({
		id: `p${i + 1}`,
		name: `Player ${i + 1}`
	}));
	const size = format === 'americano' ? 2 : 1;
	const matches: Match[] = [0, 1].map((court) => ({
		court: court + 1,
		team1: players.slice(court * size * 2, court * size * 2 + size),
		team2: players.slice(court * size * 2 + size, (court + 1) * size * 2),
		score1: 14,
		score2: 10
	}));
	const initial = players.map((player) => ({
		...player,
		points: 0,
		pointsLost: 0,
		played: 0,
		wins: 0,
		losses: 0,
		draws: 0,
		matchPoints: 0,
		byeCount: 0,
		playedWith: [],
		playedAgainst: []
	}));
	const completed = { number: 1, completed: true, matches, byes: [] };
	const next = {
		number: 2,
		matches: matches.map((match) => ({
			...match,
			score1: undefined,
			score2: undefined
		})),
		byes: []
	};
	tournament.setState({
		...createDefaultState(),
		format,
		players,
		courts: 2,
		isLocked: true,
		schedule: [completed, next],
		allRounds: [completed, next],
		leaderboard: calculateUpdatedLeaderboard(initial, matches)
	});
}

beforeEach(() => {
	const entries = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => entries.get(key) ?? null,
		setItem: (key: string, value: string) => entries.set(key, value)
	});
});
afterEach(() => vi.unstubAllGlobals());

describe.each(['americano', 'team', 'division'] as const)('%s score corrections', (format) => {
	it('rejects incomplete corrections before changing or saving completed results', () => {
		start(format);
		const before = JSON.stringify(tournament.state);
		const undoCount = tournament.undoStack.length;
		const match = tournament.state.schedule[0].matches[0];
		tournament.editMatchScoreInPlace(0, 0, { ...match, score1: undefined, score2: undefined });
		expect(JSON.stringify(tournament.state)).toBe(before);
		expect(tournament.undoStack).toHaveLength(undoCount);
		tournament.initForFormat(format);
		expect(tournament.state.schedule[0].matches[0].score1).toBe(14);
	});

	it('replaces valid results once and preserves the other match and following round', () => {
		start(format);
		const match = tournament.state.schedule[0].matches[0];
		const other = JSON.stringify(tournament.state.schedule[0].matches[1]);
		const next = JSON.stringify(tournament.state.schedule[1]);
		tournament.editMatchScoreInPlace(0, 0, { ...match, score1: 20, score2: 4 });
		const player = tournament.state.leaderboard.find((p) => p.id === match.team1[0].id);
		expect([player.points, player.pointsLost, player.played]).toEqual([20, 4, 1]);
		expect(JSON.stringify(tournament.state.schedule[0].matches[1])).toBe(other);
		expect(JSON.stringify(tournament.state.schedule[1])).toBe(next);
	});

	it('blocks finishing damaged saved rounds and allows repairing their matches individually', () => {
		start(format);
		const damaged = JSON.parse(JSON.stringify(tournament.state));
		for (const match of damaged.schedule[0].matches) {
			delete match.score1;
			delete match.score2;
		}
		tournament.setState(damaged);
		const saveHistory = vi.fn();
		expect(tournament.finishTournament(saveHistory)).toContain('Check the scores for round 1');
		expect(saveHistory).not.toHaveBeenCalled();
		for (const index of [0, 1]) {
			const match = tournament.state.schedule[0].matches[index];
			tournament.editMatchScoreInPlace(0, index, { ...match, score1: 12, score2: 12 });
		}
		expect(tournament.state.leaderboard.every((p) => p.played === 1 && p.points === 12)).toBe(true);
		expect(tournament.finishTournament(saveHistory)).toBeNull();
		expect(saveHistory).toHaveBeenCalledOnce();
	});
});

it('rejects a tied correction to a completed Division semifinal', () => {
	start('division');
	const saved = JSON.parse(JSON.stringify(tournament.state));
	saved.schedule[0].name = 'Semifinal';
	tournament.setState(saved);
	const before = JSON.stringify(tournament.state);
	const match = tournament.state.schedule[0].matches[0];
	tournament.editMatchScoreInPlace(0, 0, { ...match, score1: 12, score2: 12 });
	expect(JSON.stringify(tournament.state)).toBe(before);
	saved.schedule[0].matches[0] = { ...match, score1: 12, score2: 12 };
	tournament.setState(saved);
	const saveHistory = vi.fn();
	expect(tournament.finishTournament(saveHistory)).toContain(
		'elimination matches require a winner'
	);
	expect(saveHistory).not.toHaveBeenCalled();
});

function finishCurrentRound() {
	const roundIndex = tournament.state.schedule.length - 1;
	for (const [index, match] of tournament.state.schedule[roundIndex].matches.entries()) {
		tournament.updateMatchScore(roundIndex, index, { ...match, score1: 14, score2: 10 });
	}
	const result = tournament.completeRound();
	if (result.ties) {
		const choices = result.ties.flatMap((tie) =>
			tie.teams.slice(0, tie.places).map((team) => team.id)
		);
		expect(tournament.completeRound(choices)).toEqual({ ok: true });
	} else {
		expect(result).toEqual({ ok: true });
	}
}

function startDivisionFinal(courts: number, count = 4) {
	const players = Array.from({ length: count }, (_, index) => ({
		id: `team-${index + 1}`,
		name: `Team ${index + 1}`,
		divisionId: 'A',
		division: 'A'
	}));
	const allRounds = generateTeamSchedule({ players, courts }) as Round[];
	const initial = players.map((player) => ({
		...player,
		points: 0,
		pointsLost: 0,
		played: 0,
		wins: 0,
		losses: 0,
		draws: 0,
		matchPoints: 0,
		byeCount: 0,
		playedWith: [],
		playedAgainst: []
	}));
	tournament.setState({
		...createDefaultState(),
		format: 'division',
		players,
		courts,
		divisions: [{ id: 'A', name: 'A', courts, order: 0 }]
	});
	tournament.startTournament({ allRounds, schedule: [allRounds[0]], leaderboard: initial });
	while (tournament.state.schedule.at(-1)?.name !== 'Final') finishCurrentRound();
}

it.each([1, 2])(
	'can replay the correct Division final after a semifinal winner changes with %i courts',
	(courts) => {
		startDivisionFinal(courts);
		const durationSeconds = courts === 1 ? 73 : 0;
		const lastSemifinalIndex = tournament.state.schedule.length - 2;
		tournament.state.schedule[lastSemifinalIndex].durationSeconds = durationSeconds;
		const leagueBefore = JSON.stringify(tournament.state.schedule.filter((round) => !round.name));
		const leaderboardBefore = JSON.stringify(
			tournament.state.leaderboard.map((player) => [
				player.id,
				player.points,
				player.pointsLost,
				player.played,
				player.wins,
				player.losses,
				player.draws,
				player.matchPoints,
				player.byeCount
			])
		);
		const semifinalIndex = tournament.state.schedule.findIndex(
			(round) => round.name === 'Semifinal'
		);
		const match = tournament.state.schedule[semifinalIndex].matches[0];
		const otherSemifinal = tournament.state.schedule
			.filter((round) => round.name === 'Semifinal')
			.flatMap((round) => round.matches)[1];
		finishCurrentRound();
		tournament.editMatchScoreInPlace(semifinalIndex, 0, { ...match, score1: 4, score2: 20 });
		expect(tournament.state.schedule.some((round) => round.name === 'Final')).toBe(false);
		expect(tournament.state.schedule.at(-1)?.completed).toBe(false);
		expect(tournament.state.schedule.at(-1)?.durationSeconds).toBe(durationSeconds);
		expect(JSON.stringify(tournament.state.schedule.filter((round) => !round.name))).toBe(
			leagueBefore
		);
		expect(
			tournament.state.schedule
				.filter((round) => round.name === 'Semifinal')
				.flatMap((round) => round.matches)[1]
		).toEqual(otherSemifinal);
		expect(
			JSON.stringify(
				tournament.state.leaderboard.map((player) => [
					player.id,
					player.points,
					player.pointsLost,
					player.played,
					player.wins,
					player.losses,
					player.draws,
					player.matchPoints,
					player.byeCount
				])
			)
		).toBe(leaderboardBefore);
		tournament.updateField('roundStartedAt', Date.now() - 120_000);
		expect(tournament.completeRound()).toEqual({ ok: true });
		expect(tournament.state.schedule[lastSemifinalIndex].durationSeconds).toBe(durationSeconds);
		const final = tournament.state.schedule.at(-1)!;
		expect(final.name).toBe('Final');
		expect(final.matches[0].team1).toEqual(match.team2);
		expect(final.matches[0].team2).toEqual(otherSemifinal.team1);
		finishCurrentRound();
		const saveHistory = vi.fn();
		expect(tournament.finishTournament(saveHistory)).toBeNull();
		expect(saveHistory).toHaveBeenCalledOnce();
	}
);

it('can generate and play new semifinals after a league correction changes the qualifying teams', () => {
	startDivisionFinal(2, 5);
	const league = tournament.state.schedule.filter((round) => !round.name);
	const bottom = rankedStandings(tournament.state).at(-1)!;
	const oldSemifinalIds = tournament.state.schedule
		.filter((round) => round.name === 'Semifinal')
		.flatMap((round) =>
			round.matches.flatMap((match) => [...match.team1, ...match.team2].map((player) => player.id))
		);
	expect(oldSemifinalIds).not.toContain(bottom.id);
	const roundIndex = league.findIndex((round) =>
		round.matches.some(
			(match) =>
				(match.team1[0].id === bottom.id && match.score1 === 10) ||
				(match.team2[0].id === bottom.id && match.score2 === 10)
		)
	);
	const matchIndex = league[roundIndex].matches.findIndex(
		(match) =>
			(match.team1[0].id === bottom.id && match.score1 === 10) ||
			(match.team2[0].id === bottom.id && match.score2 === 10)
	);
	const match = league[roundIndex].matches[matchIndex];
	const corrected = {
		...match,
		score1: match.team1[0].id === bottom.id ? 24 : 0,
		score2: match.team2[0].id === bottom.id ? 24 : 0
	};
	tournament.editMatchScoreInPlace(roundIndex, matchIndex, corrected);
	expect(tournament.state.schedule.every((round) => !round.name)).toBe(true);
	expect(tournament.state.schedule.at(-1)?.completed).toBe(false);
	expect(tournament.state.schedule[roundIndex].matches[matchIndex]).toEqual(corrected);
	for (const [index, round] of league.entries()) {
		for (const [indexInRound, original] of round.matches.entries()) {
			if (index !== roundIndex || indexInRound !== matchIndex)
				expect(tournament.state.schedule[index].matches[indexInRound]).toEqual(original);
		}
	}
	expect(tournament.completeRound()).toEqual({ ok: true });
	const newSemifinalIds = tournament.state.schedule
		.at(-1)!
		.matches.flatMap((match) => [...match.team1, ...match.team2].map((player) => player.id));
	expect(newSemifinalIds).toContain(bottom.id);
	expect(tournament.state.leaderboard.every((player) => player.played === 4)).toBe(true);
	finishCurrentRound();
	expect(tournament.state.schedule.at(-1)?.name).toBe('Final');
	finishCurrentRound();
	expect(tournament.finishTournament(vi.fn())).toBeNull();
});

it('preserves a completed Division final when a semifinal correction keeps the same winner', () => {
	startDivisionFinal(2);
	finishCurrentRound();
	const final = JSON.stringify(tournament.state.schedule.at(-1));
	const semifinalIndex = tournament.state.schedule.findIndex((round) => round.name === 'Semifinal');
	const match = tournament.state.schedule[semifinalIndex].matches[0];
	tournament.editMatchScoreInPlace(semifinalIndex, 0, { ...match, score1: 15, score2: 9 });
	expect(JSON.stringify(tournament.state.schedule.at(-1))).toBe(final);
	expect(tournament.state.schedule.at(-1)?.completed).toBe(true);
});

it('measures a new duration when a completed round is reopened for replay', () => {
	start('americano');
	tournament.state.schedule[0].durationSeconds = 73;
	tournament.editRound(0);
	expect(tournament.state.schedule[0].durationSeconds).toBeUndefined();
	const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
	try {
		tournament.updateField('roundStartedAt', 5_000);
		expect(tournament.completeRound()).toEqual({ ok: true });
		expect(tournament.state.schedule[0].durationSeconds).toBe(5);
	} finally {
		now.mockRestore();
	}
});
