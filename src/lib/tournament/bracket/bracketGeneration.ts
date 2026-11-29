/**
 * Bracket Generation Module
 * Handles single bracket generation and seeding.
 */

export interface BracketTeam {
	id: string | number;
	name: string;
	side?: 'A' | 'B';
}

export interface BracketMatch {
	id: number;
	round: number;
	position: number;
	team1Id: string | number | null;
	team2Id: string | number | null;
	team1Name: string | null;
	team2Name: string | null;
	score1: number | null;
	score2: number | null;
	winnerId: string | number | null;
	completed: boolean;
	nextMatchId: number | null;
	isBye: boolean;
	prevMatch1Id?: number;
	prevMatch2Id?: number;
}

export interface Bracket {
	teams: BracketTeam[];
	matches: BracketMatch[];
	numRounds: number;
	bracketSize: number;
}

/**
 * Generate a single elimination bracket from teams.
 */
export function generateBracket(teams: BracketTeam[]): Bracket {
	const teamCount = teams.length;

	let bracketSize = 1;
	while (bracketSize < teamCount) {
		bracketSize *= 2;
	}

	const seeded = seedTeams(teams, bracketSize);
	const numRounds = Math.log2(bracketSize);
	const matches: BracketMatch[] = [];
	let matchId = 1;

	// First round
	const firstRoundMatchCount = bracketSize / 2;
	for (let i = 0; i < firstRoundMatchCount; i++) {
		const team1 = seeded[i * 2];
		const team2 = seeded[i * 2 + 1];

		matches.push({
			id: matchId++,
			round: 1,
			position: i,
			team1Id: team1 ? team1.id : null,
			team2Id: team2 ? team2.id : null,
			team1Name: team1 ? team1.name : 'BYE',
			team2Name: team2 ? team2.name : 'BYE',
			score1: null,
			score2: null,
			winnerId: null,
			completed: false,
			nextMatchId: null,
			isBye: !team1 || !team2
		});
	}

	// Subsequent rounds
	for (let round = 2; round <= numRounds; round++) {
		const matchesInRound = bracketSize / Math.pow(2, round);
		const prevRoundStart = matches.length - matchesInRound * 2;

		for (let i = 0; i < matchesInRound; i++) {
			const prevMatch1 = matches[prevRoundStart + i * 2];
			const prevMatch2 = matches[prevRoundStart + i * 2 + 1];

			const newMatch: BracketMatch = {
				id: matchId++,
				round,
				position: i,
				team1Id: null,
				team2Id: null,
				team1Name: null,
				team2Name: null,
				score1: null,
				score2: null,
				winnerId: null,
				completed: false,
				nextMatchId: null,
				isBye: false,
				prevMatch1Id: prevMatch1.id,
				prevMatch2Id: prevMatch2.id
			};

			prevMatch1.nextMatchId = newMatch.id;
			prevMatch2.nextMatchId = newMatch.id;

			matches.push(newMatch);
		}
	}

	return resolveBracketByes({ teams, matches, numRounds, bracketSize });
}

export function updateBracketResult(
	bracket: Bracket,
	matchId: number,
	score1: number | null,
	score2: number | null
): Bracket {
	const matches = resolveBracketByes(bracket).matches;
	const match = matches.find((m) => m.id === matchId);
	if (
		!match ||
		match.team1Id == null ||
		match.team2Id == null ||
		[score1, score2].some((score) => score != null && (!Number.isInteger(score) || score < 0))
	)
		return bracket;

	match.score1 = score1;
	match.score2 = score2;
	match.completed = score1 != null && score2 != null && score1 !== score2;
	match.winnerId =
		match.completed && score1 != null && score2 != null
			? score1 > score2
				? match.team1Id
				: match.team2Id
			: null;

	clearDownstream(matches, match.id);

	return resolveBracketByes({ ...bracket, matches });
}

/** Keep entrant order while spreading first-round vacancies across both halves. */
export function seedTeams(teams: BracketTeam[], bracketSize: number): (BracketTeam | null)[] {
	if (teams.length === bracketSize) return [...teams];
	const sideA = teams.filter((team) => team.side === 'A');
	const sideB = teams.filter((team) => team.side === 'B');
	let ordered = teams;
	if (sideA.length && sideB.length) {
		const unassigned = teams.filter((team) => !team.side);
		ordered = [
			...sideA,
			...unassigned.filter((_, index) => index % 2 === 0),
			...sideB,
			...unassigned.filter((_, index) => index % 2 !== 0)
		];
	}
	const slots = new Array<BracketTeam | null>(bracketSize).fill(null);
	const firstRoundMatches = bracketSize / 2;
	let spread = [0];
	for (let width = 1; width < firstRoundMatches; width *= 2) {
		spread = spread.flatMap((position) => [position, position + width]);
	}
	const byePositions = new Set(spread.slice(0, bracketSize - ordered.length));
	let entrant = 0;
	for (let index = 0; index < bracketSize && entrant < ordered.length; index++) {
		if (index % 2 === 1 && byePositions.has(Math.floor(index / 2))) continue;
		slots[index] = ordered[entrant++];
	}
	return slots;
}

/**
 * Get team by ID from teams array.
 */
export function getTeamById(teams: BracketTeam[], id: string | number): BracketTeam | undefined {
	return teams.find((t) => t.id === id);
}

/**
 * Resolve empty branches in round order, including brackets saved before bye propagation.
 * A missing entrant advances only once both source matches have finished.
 */
export function resolveBracketByes<T extends { teams: BracketTeam[]; matches: BracketMatch[] }>(
	bracket: T
): T {
	const matches = bracket.matches.map((match) => ({ ...match }));
	const byId = new Map(matches.map((match) => [match.id, match]));
	for (const match of [...matches].sort((a, b) => a.round - b.round)) {
		const source1 = match.prevMatch1Id == null ? undefined : byId.get(match.prevMatch1Id);
		const source2 = match.prevMatch2Id == null ? undefined : byId.get(match.prevMatch2Id);
		let sourcesCompleted = true;
		for (const [source, slot] of [
			[source1, 1],
			[source2, 2]
		] as const) {
			if (!source) continue;
			sourcesCompleted &&= source.completed;
			const winner =
				source.winnerId != null ? getTeamById(bracket.teams, source.winnerId) : undefined;
			const id = winner?.id ?? null;
			if (match[`team${slot}Id`] !== id) {
				match.score1 = null;
				match.score2 = null;
				match.winnerId = null;
				match.completed = false;
			}
			match[`team${slot}Id`] = id;
			match[`team${slot}Name`] = winner?.name ?? null;
		}
		match.isBye = sourcesCompleted && (match.team1Id == null || match.team2Id == null);
		if (match.isBye) {
			match.winnerId = match.team1Id ?? match.team2Id;
			match.completed = true;
		} else if (match.team1Id == null || match.team2Id == null) {
			match.winnerId = null;
			match.completed = false;
		}
	}
	return { ...bracket, matches };
}

function clearDownstream(matches: BracketMatch[], matchId: number): void {
	const match = matches.find((m) => m.id === matchId);
	if (!match?.nextMatchId) return;

	const nextMatch = matches.find((m) => m.id === match.nextMatchId);
	if (!nextMatch) return;

	if (nextMatch.prevMatch1Id === matchId) {
		nextMatch.team1Id = null;
		nextMatch.team1Name = null;
	} else if (nextMatch.prevMatch2Id === matchId) {
		nextMatch.team2Id = null;
		nextMatch.team2Name = null;
	}

	nextMatch.score1 = null;
	nextMatch.score2 = null;
	nextMatch.winnerId = null;
	nextMatch.completed = false;

	clearDownstream(matches, nextMatch.id);
}

/**
 * Get round name (Final, Semi-final, etc.).
 */
export function getRoundName(round: number, totalRounds: number): string {
	const fromEnd = totalRounds - round;
	if (fromEnd === 0) return 'Final';
	if (fromEnd === 1) return 'Semi-Finals';
	if (fromEnd === 2) return 'Quarter-Finals';
	return `Round ${round}`;
}
