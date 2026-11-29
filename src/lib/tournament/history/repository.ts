/**
 * History Repository
 * Pure data layer for tournament history storage.
 */

import { StorageService } from '$lib/shared/storage';
import {
	hasMatchResult,
	rankDivisionTeams,
	rankedStandings,
	sortLeaderboard,
	usesIndividualStandings
} from '../scoring/playerStats';
import { hasPlayoffWinner, hasValidPlayoffSources } from '../scoring/playoffGenerator';
import type { TournamentState } from '../core/state';

const HISTORY_KEY = 'padel_history_v1';
const MAX_HISTORY_ITEMS = 20;

export interface HistorySummary {
	date: string;
	name: string;
	notes: string;
	format: string;
	winner: string;
	playerCount: number;
	roundCount: number;
}

export interface HistoryItem {
	id: string;
	savedAt: string;
	summary: HistorySummary;
	data: TournamentState;
}

function getHistoryWinner(state: TournamentState): string {
	if (usesIndividualStandings(state.format)) {
		const standings = rankedStandings({
			format: state.format,
			leaderboard: state.leaderboard,
			rankingCriteria: state.rankingCriteria
		});
		return (
			standings
				.filter((p) => p.currentRank === 1 && hasMatchResult(p))
				.map((p) => p.name)
				.join(' & ') || 'No winner'
		);
	}
	if (state.format === 'division') {
		const leaders = rankDivisionTeams(state.leaderboard, state.tiebreaker).filter(
			(team) => team.currentRank === 1
		);
		const winners = new Map<string, string[]>();
		for (const team of leaders) {
			const division = team.division || 'A';
			if (!winners.has(division)) winners.set(division, []);
			if (team.played || team.matchPoints || team.wins || team.points)
				winners.get(division)!.push(team.name);
		}
		const final = state.schedule?.find((round) => round.name === 'Final');
		const semifinals =
			state.schedule
				?.filter((round) => round.name === 'Semifinal')
				.flatMap((round) => round.matches) ?? [];
		for (const match of final?.matches ?? []) {
			const finalist = match.team1[0];
			if (!finalist) continue;
			const division =
				finalist.division || state.players.find((team) => team.id === finalist.id)?.division || 'A';
			const { score1, score2 } = match;
			const winner = !hasValidPlayoffSources(match, semifinals)
				? ['Semifinal needs correction']
				: !hasPlayoffWinner(match)
					? []
					: (score1! > score2! ? match.team1 : match.team2).map((team) => team.name);
			winners.set(division, winner);
		}
		return (
			[...winners.keys()]
				.sort()
				.map((division) => {
					const names = winners.get(division)!;
					const result = names.join(' & ') || 'No winner';
					return winners.size > 1 ? `${division}: ${result}` : result;
				})
				.join(' · ') || 'No winner'
		);
	}
	if (state.format === 'winners-court') return 'See court results';
	if (state.format === 'bracket') {
		const final = state.bracket?.matches?.find((match: any) => !match.nextMatchId);
		return (
			state.bracket?.teams.find((team: any) => team.id === final?.winnerId)?.name || 'No winner'
		);
	}
	return sortLeaderboard(state.leaderboard, state.rankingCriteria)[0]?.name || 'No winner';
}

/**
 * Get all past tournaments.
 */
export function getHistory(): HistoryItem[] {
	const history = StorageService.getItem<HistoryItem[]>(HISTORY_KEY, []) || [];
	return history.map((item) =>
		(item.data?.format === 'division' || usesIndividualStandings(item.data?.format)) &&
		Array.isArray(item.data.leaderboard)
			? { ...item, summary: { ...item.summary, winner: getHistoryWinner(item.data) } }
			: item
	);
}

/**
 * Get a specific tournament by ID.
 */
export function getHistoryItem(id: string): HistoryItem | null {
	const history = getHistory();
	return history.find((item) => item.id === id) || null;
}

/**
 * Save a tournament to history.
 */
export function saveToHistory(stateSnapshot: TournamentState): HistoryItem {
	const history = getHistory();

	const record: HistoryItem = {
		id: Date.now().toString(),
		savedAt: new Date().toISOString(),
		summary: {
			date: new Date().toISOString(),
			name: stateSnapshot.tournamentName || '',
			notes: stateSnapshot.tournamentNotes || '',
			format: stateSnapshot.format,
			winner: getHistoryWinner(stateSnapshot),
			playerCount: stateSnapshot.players.length,
			roundCount:
				(stateSnapshot.bracket
					? Math.max(...stateSnapshot.bracket.matches.map((match: any) => match.round), 0)
					: 0) ||
				(stateSnapshot.winnersCourt
					? Math.max(
							...Object.values(stateSnapshot.winnersCourt.sides).map(
								(side: any) =>
									side.history.length + (side.courts.some((court: any) => court.winner) ? 1 : 0)
							),
							0
						)
					: stateSnapshot.schedule.filter((round) => round.completed).length)
		},
		data: stateSnapshot
	};

	history.unshift(record);

	// Limit history to prevent storage issues
	if (history.length > MAX_HISTORY_ITEMS) {
		history.pop();
	}

	if (!StorageService.setItem(HISTORY_KEY, history)) {
		throw new Error('Tournament history could not be saved.');
	}
	return record;
}

/**
 * Delete a tournament from history.
 */
export function deleteFromHistory(id: string): boolean {
	const history = getHistory();
	const index = history.findIndex((item) => item.id === id);

	if (index === -1) return false;

	history.splice(index, 1);
	StorageService.setItem(HISTORY_KEY, history);
	return true;
}

/**
 * Clear all history.
 */
export function clearAllHistory(): void {
	StorageService.removeItem(HISTORY_KEY);
}
