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
		const s1 = match.score1 || 0;
		const s2 = match.score2 || 0;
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

export function rankDivisionTeams<T extends DivisionScore & { division?: string }>(
	teams: T[],
	tiebreaker?: 'difference' | 'most_won' | 'shared'
) {
	const previous = new Map<string, { team: T; position: number; rank: number }>();
	return [...teams]
		.sort((a, b) => compareDivisionScores(a, b, tiebreaker))
		.map((team) => {
			const division = team.division || 'A';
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
type Standing = DivisionScore & {
	id: string | number;
	played?: number;
	draws?: number;
	division?: string;
};
export const rankingLabels = {
	points: 'Points',
	wins: 'Wins',
	winRatio: 'Win%',
	pointRatio: 'Pts%',
	matchPoints: 'Match points'
} as const;

export function rankingValue(player: Standing, criteria: string = 'points'): number {
	const points = player.points ?? 0;
	const wins = player.wins ?? 0;
	if (criteria === 'matchPoints') return player.matchPoints ?? 0;
	if (criteria === 'wins') return wins;
	if (criteria === 'winRatio') return player.played ? wins / player.played : 0;
	const total = points + (player.pointsLost ?? 0);
	if (criteria === 'pointRatio') return total ? points / total : 0;
	return points;
}

export function sortLeaderboard<T extends Standing>(
	leaderboard: T[],
	criteria = 'points',
	tiebreaker?: 'difference' | 'most_won' | 'shared'
): T[] {
	return [...leaderboard].sort((a, b) => {
		if (criteria === 'matchPoints') return compareDivisionScores(a, b, tiebreaker);
		const difference = rankingValue(b, criteria) - rankingValue(a, criteria);
		if (criteria === 'winRatio' || criteria === 'pointRatio') {
			return Math.abs(difference) > 0.001 ? difference : (b.points ?? 0) - (a.points ?? 0);
		}
		return (
			difference ||
			(b.points ?? 0) - (a.points ?? 0) ||
			(b.wins ?? 0) - (a.wins ?? 0) ||
			(a.pointsLost ?? 0) - (b.pointsLost ?? 0)
		);
	});
}

export function hasMatchResult(player: Standing) {
	return Boolean(
		player.played || player.points || player.pointsLost || player.wins || player.draws
	);
}

export function usesIndividualStandings(format: string | undefined) {
	return format === 'americano' || format === 'mexicano';
}

function rankIndividualPlayers<T extends Standing>(players: T[], criteria = 'points') {
	function compare(a: T, b: T) {
		return (
			Number(hasMatchResult(b)) - Number(hasMatchResult(a)) ||
			rankingValue(b, criteria) - rankingValue(a, criteria) ||
			(b.points ?? 0) - (a.points ?? 0) ||
			(b.wins ?? 0) - (a.wins ?? 0) ||
			(b.draws ?? 0) - (a.draws ?? 0) ||
			(a.pointsLost ?? 0) - (b.pointsLost ?? 0)
		);
	}
	let rank = 0;
	return [...players].sort(compare).map((player, i, sorted) => {
		if (i === 0 || compare(sorted[i - 1], player) !== 0) rank = i + 1;
		return { ...player, currentRank: rank };
	});
}

export function rankedStandings<T extends Standing>(state: {
	leaderboard: T[];
	format: string;
	rankingCriteria?: string;
	hideLeaderboard?: boolean;
	tiebreaker?: 'difference' | 'most_won' | 'shared';
}) {
	const rows =
		state.format === 'division'
			? rankDivisionTeams(state.leaderboard, state.tiebreaker)
			: usesIndividualStandings(state.format)
				? rankIndividualPlayers(state.leaderboard, state.rankingCriteria)
				: sortLeaderboard(state.leaderboard, state.rankingCriteria).map((player, i) => ({
						...player,
						currentRank: i + 1
					}));
	if (state.hideLeaderboard) rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
	if (state.format === 'division')
		rows.sort((a, b) => (a.division || 'A').localeCompare(b.division || 'A'));
	return rows;
}

export function standingMetric(player: Standing, criteria: string) {
	const value = rankingValue(player, criteria);
	if (criteria === 'winRatio' || criteria === 'pointRatio')
		return `${Math.round(value * 100)}% ${criteria === 'winRatio' ? 'wins' : 'points'}`;
	return `${value} ${criteria === 'wins' ? 'wins' : criteria === 'matchPoints' ? 'MP' : 'pts'}`;
}
