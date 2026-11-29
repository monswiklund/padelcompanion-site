import type { DivisionConfig, Match, Player, Round, TournamentState } from '../core/state';
import { compareDivisionScores, sortLeaderboard, type LeaderboardPlayer } from './playerStats';
import { isValidScoreValue } from './scoreValidation';

type PlayoffState = Pick<
	TournamentState,
	'players' | 'leaderboard' | 'divisions' | 'schedule' | 'tiebreaker' | 'divisionCourts'
>;

/** Resolve current IDs as well as labels from older saved tournaments. */
export function getPlayoffDivisionId(
	player: Pick<Player, 'divisionId' | 'division'>,
	divisions: DivisionConfig[]
): string {
	return (
		divisions.find((division) => division.id === player.divisionId)?.id ||
		divisions.find((division) => division.name === player.division)?.id ||
		player.divisionId ||
		player.division ||
		divisions[0]?.id ||
		'A'
	);
}

function getDivisions(state: PlayoffState): DivisionConfig[] {
	if (state.divisions?.length) {
		return [...state.divisions].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
	}
	return [...new Set(state.players.map((player) => getPlayoffDivisionId(player, [])))]
		.sort()
		.map((id, order) => ({ id, name: id, courts: state.divisionCourts || 2, order }));
}

function nextRoundNumber(rounds: Round[]): number {
	return Math.max(rounds.length, ...rounds.map((round) => round.number || 0)) + 1;
}

function createRound(name: string, matches: Match[], players: Player[], number: number): Round {
	const activeIds = new Set(
		matches.flatMap((match) => [...match.team1, ...match.team2].map((player) => player.id))
	);
	return {
		number,
		name,
		matches,
		byes: players.filter((player) => !activeIds.has(player.id)),
		completed: false
	};
}

function qualificationGroups(state: PlayoffState) {
	const divisions = getDivisions(state);
	const byId = new Map(
		state.players.map((player) => [String(player.id), getPlayoffDivisionId(player, divisions)])
	);
	return divisions.map((division) => {
		const entries = state.leaderboard.filter((entry) => byId.get(String(entry.id)) === division.id);
		const ranked = sortLeaderboard(entries as LeaderboardPlayer[], 'matchPoints', state.tiebreaker);
		const cutoff = ranked[3];
		const tied =
			cutoff && ranked[4] && compareDivisionScores(cutoff, ranked[4], state.tiebreaker) === 0
				? ranked.filter((entry) => compareDivisionScores(entry, cutoff, state.tiebreaker) === 0)
				: [];
		return { division, ranked, tied, places: tied.length ? 4 - ranked.indexOf(tied[0]) : 0 };
	});
}

export function qualificationTies(state: PlayoffState) {
	return qualificationGroups(state)
		.filter((group) => group.places > 0)
		.map(({ division, tied, places }) => ({
			division: division.name,
			teams: tied.map(({ id, name }) => ({ id, name })),
			places
		}));
}

export function validQualifierChoices(
	ties: ReturnType<typeof qualificationTies>,
	choices: (string | number)[]
) {
	const choiceIds = new Set(choices.map(String));
	return (
		choices.length === ties.reduce((sum, tie) => sum + tie.places, 0) &&
		ties.every(
			(tie) => tie.teams.filter((team) => choiceIds.has(String(team.id))).length === tie.places
		)
	);
}

/** Top four qualify; one-court divisions play their semifinals in separate rounds. */
export function generateSemifinalRounds(
	state: PlayoffState,
	choices?: (string | number)[]
): Round[] {
	const saved = state.schedule.find((round) => round.name === 'Semifinal');
	const selected = choices ?? saved?.qualifierChoices;
	const selectedIds = selected ? new Set(selected.map(String)) : undefined;
	// Older tournaments already in the playoffs used standings order for the cutoff.
	const legacyDraw = saved && !selected;
	const waves: Match[][] = [];
	let courtOffset = 0;
	for (const { division, ranked, tied, places } of qualificationGroups(state)) {
		const courts = Math.max(1, division.courts || 1);
		const tiedIds = new Set(tied.map((entry) => String(entry.id)));
		if (
			!legacyDraw &&
			places &&
			tied.filter((entry) => selectedIds?.has(String(entry.id))).length !== places
		)
			return [];
		const top = ranked
			.filter(
				(entry) =>
					legacyDraw || !tiedIds.has(String(entry.id)) || selectedIds?.has(String(entry.id))
			)
			.map((entry) => state.players.find((player) => String(player.id) === String(entry.id)))
			.filter((player): player is Player => Boolean(player))
			.slice(0, 4);
		if (top.length === 4) {
			[
				[top[0], top[3]],
				[top[1], top[2]]
			].forEach(([team1, team2], index) => {
				const wave = Math.floor(index / courts);
				(waves[wave] ??= []).push({
					court: courtOffset + (index % courts) + 1,
					team1: [team1],
					team2: [team2]
				});
			});
		}
		courtOffset += courts;
	}
	return waves.map((matches, index) =>
		createRound('Semifinal', matches, state.players, nextRoundNumber(state.schedule) + index)
	);
}

export function generateSemifinals(state: PlayoffState): Round {
	return (
		generateSemifinalRounds(state)[0] ??
		createRound('Semifinal', [], state.players, nextRoundNumber(state.schedule))
	);
}

export function hasPlayoffWinner(match: Pick<Match, 'score1' | 'score2'>): boolean {
	return (
		match.score1 != null &&
		match.score2 != null &&
		isValidScoreValue(match.score1) &&
		isValidScoreValue(match.score2) &&
		match.score1 !== match.score2
	);
}

type PlayoffResultMatch = Pick<Match, 'score1' | 'score2'> & {
	team1: Pick<Player, 'id'>[];
	team2: Pick<Player, 'id'>[];
};

/** Validate saved finalist identities without discarding scores from older tournaments. */
export function hasValidPlayoffSources(
	final: PlayoffResultMatch,
	semifinals: PlayoffResultMatch[]
): boolean {
	const sameTeam = (first: Pick<Player, 'id'>[], second: Pick<Player, 'id'>[]) =>
		first.length === second.length &&
		first.every((player) => second.some((other) => String(other.id) === String(player.id)));
	const finalists = [final.team1, final.team2];
	const sources = finalists.map((team) =>
		semifinals.find((match) => sameTeam(team, match.team1) || sameTeam(team, match.team2))
	);
	// Finals-only snapshots predate the saved semifinal history contract.
	if (sources.every((source) => !source)) return true;
	return (
		sources[0] !== sources[1] &&
		sources.every(
			(source, index) =>
				!!source &&
				hasPlayoffWinner(source) &&
				sameTeam(source.score1! > source.score2! ? source.team1 : source.team2, finalists[index])
		)
	);
}

/** Group semifinal winners by division, even when their matches ran in different rounds. */
export function generateFinals(semifinalRounds: Round | Round[], state?: PlayoffState): Round {
	const rounds = Array.isArray(semifinalRounds) ? semifinalRounds : [semifinalRounds];
	const semifinals = rounds.flatMap((round) => round.matches);
	const divisions = state ? getDivisions(state) : [];
	const players = state?.players ?? semifinals.flatMap((match) => [...match.team1, ...match.team2]);
	const matchesByDivision = new Map<string, Match[]>();
	for (const match of semifinals) {
		const entrant =
			players.find((player) => String(player.id) === String(match.team1[0]?.id)) ?? match.team1[0];
		if (!entrant) continue;
		const divisionId = getPlayoffDivisionId(entrant, divisions);
		const grouped = matchesByDivision.get(divisionId) ?? [];
		grouped.push(match);
		matchesByDivision.set(divisionId, grouped);
	}
	const matches: Match[] = [];
	let courtOffset = 0;
	const courtByDivision = new Map(
		divisions.map((division) => {
			const court = courtOffset + 1;
			courtOffset += Math.max(1, division.courts || 1);
			return [division.id, court] as const;
		})
	);
	for (const [divisionId, divisionMatches] of matchesByDivision) {
		if (divisionMatches.length !== 2 || divisionMatches.some((match) => !hasPlayoffWinner(match))) {
			return createRound('Final', [], players, nextRoundNumber(state?.schedule ?? rounds));
		}
		const winners = divisionMatches.map((match) =>
			match.score1! > match.score2! ? match.team1 : match.team2
		);
		matches.push({
			court:
				courtByDivision.get(divisionId) ?? Math.min(...divisionMatches.map((match) => match.court)),
			team1: winners[0],
			team2: winners[1]
		});
	}
	return createRound('Final', matches, players, nextRoundNumber(state?.schedule ?? rounds));
}

function samePairing(first: Match, second: Match): boolean {
	const firstIds = [...first.team1, ...first.team2].map((player) => player.id);
	const secondIds = [...second.team1, ...second.team2].map((player) => player.id);
	return firstIds.length === secondIds.length && firstIds.every((id) => secondIds.includes(id));
}

/** Derive the next wave from saved matches rather than an ephemeral playoff cursor. */
export function generateNextDivisionPlayoffRound(
	state: PlayoffState,
	choices?: (string | number)[]
): Round | null {
	if (state.schedule.some((round) => round.name === 'Final')) return null;
	const semifinals = state.schedule.filter((round) => round.name === 'Semifinal');
	const played = semifinals.flatMap((round) => round.matches);
	for (const wave of generateSemifinalRounds(state, choices)) {
		const remaining = wave.matches.filter(
			(match) => !played.some((existing) => samePairing(match, existing))
		);
		if (remaining.length > 0) {
			const round = createRound(
				'Semifinal',
				remaining,
				state.players,
				nextRoundNumber(state.schedule)
			);
			if (!semifinals.length && choices?.length) round.qualifierChoices = [...choices];
			return round;
		}
	}
	if (semifinals.length === 0) return null;
	const final = generateFinals(semifinals, state);
	return final.matches.length > 0 ? final : null;
}
