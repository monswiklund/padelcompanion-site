/**
 * Player Stats Module
 * Handles updating and subtracting player statistics.
 * Pure functions - no state mutation.
 */

export interface LeaderboardPlayer {
	id: string | number;
	name: string;
	points: number;
	played: number;
	pointsLost: number;
	wins: number;
	losses: number;
	draws: number;
	matchPoints: number;
	playedWith?: (string | number)[];
	playedAgainst?: (string | number)[];
	byeCount?: number;
	previousRank?: number;
	division?: string;
	divisionId?: string;
}

/**
 * Update player stats for a set of players based on match results.
 */
export function calculateUpdatedLeaderboard(
	currentLeaderboard: LeaderboardPlayer[],
	matches: any[],
	byes: any[] = []
): LeaderboardPlayer[] {
	const newLeaderboard = currentLeaderboard.map((p) => ({
		...p,
		playedWith: p.playedWith ? [...p.playedWith] : [],
		playedAgainst: p.playedAgainst ? [...p.playedAgainst] : []
	}));

	matches.forEach((match) => {
		if (
			match.score1 == null ||
			match.score2 == null ||
			!Number.isFinite(match.score1) ||
			!Number.isFinite(match.score2)
		) {
			return;
		}
		const s1 = match.score1;
		const s2 = match.score2;
		const t1Won = s1 > s2;
		const t2Won = s2 > s1;
		const isDraw = s1 === s2;

		const updatePlayer = (
			id: string | number,
			pFor: number,
			pAgainst: number,
			won: boolean,
			draw: boolean,
			partnerId?: string | number,
			opponentIds: (string | number)[] = []
		) => {
			const pIdx = newLeaderboard.findIndex((p) => p.id === id);
			if (pIdx !== -1) {
				const p = newLeaderboard[pIdx];
				p.points += pFor;
				p.pointsLost += pAgainst;
				p.played += 1;
				if (won) {
					p.wins += 1;
					p.matchPoints = (p.matchPoints || 0) + 3;
				} else if (draw) {
					p.draws = (p.draws || 0) + 1;
					p.matchPoints = (p.matchPoints || 0) + 1;
				} else {
					p.losses = (p.losses || 0) + 1;
				}
				if (partnerId) {
					p.playedWith = [...(p.playedWith || []), partnerId];
				}
				if (opponentIds.length > 0) {
					p.playedAgainst = [...(p.playedAgainst || []), ...opponentIds];
				}
			}
		};

		match.team1.forEach((p: any) =>
			updatePlayer(
				p.id,
				s1,
				s2,
				t1Won,
				isDraw,
				match.team1.length > 1 ? match.team1.find((px: any) => px.id !== p.id)?.id : undefined,
				match.team2.map((opponent: any) => opponent.id)
			)
		);
		match.team2.forEach((p: any) =>
			updatePlayer(
				p.id,
				s2,
				s1,
				t2Won,
				isDraw,
				match.team2.length > 1 ? match.team2.find((px: any) => px.id !== p.id)?.id : undefined,
				match.team1.map((opponent: any) => opponent.id)
			)
		);
	});

	// Update byes
	byes.forEach((bp) => {
		const pIdx = newLeaderboard.findIndex((p) => p.id === bp.id);
		if (pIdx !== -1) {
			newLeaderboard[pIdx].byeCount = (newLeaderboard[pIdx].byeCount || 0) + 1;
		}
	});

	return newLeaderboard;
}

type DivisionScore = Partial<
	Pick<LeaderboardPlayer, 'matchPoints' | 'points' | 'pointsLost' | 'wins'>
>;

export function compareDivisionScores(
	a: DivisionScore,
	b: DivisionScore,
	tiebreaker: 'difference' | 'most_won' | 'shared' = 'difference'
): number {
	const matchPoints = (b.matchPoints ?? 0) - (a.matchPoints ?? 0);
	if (matchPoints || tiebreaker === 'shared') return matchPoints;
	const points = (b.points ?? 0) - (a.points ?? 0);
	const difference =
		tiebreaker === 'difference' ? points - (b.pointsLost ?? 0) + (a.pointsLost ?? 0) : points;
	return difference || (b.wins ?? 0) - (a.wins ?? 0);
}

type DivisionInfo = { id: string; name: string; order?: number };

function findDivisionConfig(
	team: { division?: string; divisionId?: string },
	divisions?: DivisionInfo[]
): DivisionInfo | undefined {
	if (!divisions?.length) return undefined;
	return (
		divisions.find((d) => d.id === team.divisionId) ??
		divisions.find((d) => d.name === team.division) ??
		divisions.find((d) => d.id === team.division)
	);
}

function resolveDivisionKey(
	team: { division?: string; divisionId?: string },
	divisions?: DivisionInfo[]
): string {
	return (
		findDivisionConfig(team, divisions)?.id ||
		team.divisionId ||
		team.division ||
		divisions?.[0]?.id ||
		'A'
	);
}

function compareDivisionOrder(
	a: { division?: string; divisionId?: string },
	b: { division?: string; divisionId?: string },
	divisions?: DivisionInfo[]
): number {
	if (divisions?.length) {
		const divA = findDivisionConfig(a, divisions);
		const divB = findDivisionConfig(b, divisions);
		const orderA = divA ? (divA.order ?? divisions.indexOf(divA)) : Number.MAX_SAFE_INTEGER;
		const orderB = divB ? (divB.order ?? divisions.indexOf(divB)) : Number.MAX_SAFE_INTEGER;
		if (orderA !== orderB) return orderA - orderB;
	}
	return resolveDivisionKey(a, divisions).localeCompare(resolveDivisionKey(b, divisions));
}

export function rankDivisionTeams<
	T extends DivisionScore & { division?: string; divisionId?: string }
>(
	teams: T[],
	tiebreaker?: 'difference' | 'most_won' | 'shared',
	divisions?: DivisionInfo[]
) {
	const previous = new Map<string, { team: T; position: number; rank: number }>();
	return [...teams]
		.sort((a, b) => compareDivisionScores(a, b, tiebreaker))
		.map((team) => {
			const division = resolveDivisionKey(team, divisions);
			const last = previous.get(division);
			const position = (last?.position ?? 0) + 1;
			const rank =
				last && compareDivisionScores(last.team, team, tiebreaker) === 0 ? last.rank : position;
			previous.set(division, { team, position, rank });
			return { ...team, currentRank: rank };
		});
}

/**
 * Sorts leaderboard based on points, wins, and other criteria.
 */
export type Standing = DivisionScore & {
	id: string | number;
	played?: number;
	draws?: number;
	division?: string;
	divisionId?: string;
};
export const rankingLabels = {
	points: 'Points',
	avgPoints: 'Avg pts',
	wins: 'Wins',
	winRatio: 'Win%',
	pointRatio: 'Pts%',
	matchPoints: 'Match points'
} as const;

export function rankingValue(player: Standing, criteria: string = 'points'): number {
	const points = player.points ?? 0;
	const wins = player.wins ?? 0;
	const played = player.played ?? 0;
	if (criteria === 'matchPoints') return player.matchPoints ?? 0;
	if (criteria === 'avgPoints') return played ? points / played : 0;
	if (criteria === 'wins') return wins;
	if (criteria === 'winRatio') return played ? wins / played : 0;
	const total = points + (player.pointsLost ?? 0);
	if (criteria === 'pointRatio') return total ? points / total : 0;
	return points;
}

/** Exact rational comparison of b's ratio minus a's ratio (transitive, zero epsilon). */
function compareRatio(numA: number, denA: number, numB: number, denB: number): number {
	if (denA <= 0 && denB <= 0) return 0;
	if (denA <= 0) return numB > 0 ? 1 : numB < 0 ? -1 : 0;
	if (denB <= 0) return numA > 0 ? -1 : numA < 0 ? 1 : 0;
	return numB * denA - numA * denB;
}

function comparePrimaryCriterion(a: Standing, b: Standing, criteria: string): number {
	if (criteria === 'winRatio') {
		return compareRatio(a.wins ?? 0, a.played ?? 0, b.wins ?? 0, b.played ?? 0);
	}
	if (criteria === 'pointRatio') {
		const totalA = (a.points ?? 0) + (a.pointsLost ?? 0);
		const totalB = (b.points ?? 0) + (b.pointsLost ?? 0);
		return compareRatio(a.points ?? 0, totalA, b.points ?? 0, totalB);
	}
	if (criteria === 'avgPoints') {
		return compareRatio(a.points ?? 0, a.played ?? 0, b.points ?? 0, b.played ?? 0);
	}
	if (criteria === 'wins') {
		return (b.wins ?? 0) - (a.wins ?? 0);
	}
	return (b.points ?? 0) - (a.points ?? 0);
}

export function compareStandings(
	a: Standing,
	b: Standing,
	criteria = 'points',
	tiebreaker?: 'difference' | 'most_won' | 'shared'
): number {
	if (criteria === 'matchPoints') return compareDivisionScores(a, b, tiebreaker);
	return (
		Number(hasMatchResult(b)) - Number(hasMatchResult(a)) ||
		comparePrimaryCriterion(a, b, criteria) ||
		(b.points ?? 0) - (a.points ?? 0) ||
		(b.wins ?? 0) - (a.wins ?? 0) ||
		(b.draws ?? 0) - (a.draws ?? 0) ||
		(a.pointsLost ?? 0) - (b.pointsLost ?? 0)
	);
}

export function sortLeaderboard<T extends Standing>(
	leaderboard: T[],
	criteria = 'points',
	tiebreaker?: 'difference' | 'most_won' | 'shared'
): T[] {
	return [...leaderboard].sort((a, b) => compareStandings(a, b, criteria, tiebreaker));
}

export function hasMatchResult(player: Standing) {
	return Boolean(
		player.played || player.points || player.pointsLost || player.wins || player.draws
	);
}

export function usesIndividualStandings(format: string | undefined) {
	return format === 'americano' || format === 'mexicano';
}

function rankByStandings<T extends Standing>(
	players: T[],
	criteria = 'points',
	tiebreaker?: 'difference' | 'most_won' | 'shared'
) {
	let rank = 0;
	return sortLeaderboard(players, criteria, tiebreaker).map((player, i, sorted) => {
		if (i === 0 || compareStandings(sorted[i - 1], player, criteria, tiebreaker) !== 0) rank = i + 1;
		return { ...player, currentRank: rank };
	});
}

export function rankedStandings<T extends Standing>(state: {
	leaderboard: T[];
	format: string;
	rankingCriteria?: string;
	hideLeaderboard?: boolean;
	tiebreaker?: 'difference' | 'most_won' | 'shared';
	divisions?: DivisionInfo[];
}) {
	const rows =
		state.format === 'division'
			? rankDivisionTeams(state.leaderboard, state.tiebreaker, state.divisions)
			: rankByStandings(state.leaderboard, state.rankingCriteria, state.tiebreaker);
	if (state.hideLeaderboard) rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
	if (state.format === 'division') {
		rows.sort((a, b) => compareDivisionOrder(a, b, state.divisions));
	}
	return rows;
}

export function standingMetric(player: Standing, criteria: string) {
	const value = rankingValue(player, criteria);
	if (criteria === 'winRatio' || criteria === 'pointRatio')
		return `${Math.round(value * 100)}% ${criteria === 'winRatio' ? 'wins' : 'points'}`;
	if (criteria === 'avgPoints') return `${value.toFixed(1)} avg pts`;
	return `${value} ${criteria === 'wins' ? 'wins' : criteria === 'matchPoints' ? 'MP' : 'pts'}`;
}
