/**
 * History Repository
 * Pure data layer for tournament history storage.
 */

import { StorageService } from '$lib/shared/storage';
import { createId } from '$lib/shared/utils';
import {
	hasMatchResult,
	rankDivisionTeams,
	rankedStandings,
	rankingValue,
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

function resolveBracketWinnerName(bracket: any): string {
	if (!bracket) return 'No winner';
	const teams = Array.isArray(bracket.teams) ? bracket.teams : [];
	const findName = (match: any): string | null => {
		if (!match) return null;
		const winnerId = match.winnerId ?? match.winner?.id;
		if (winnerId != null) {
			return (
				match.winner?.name ||
				teams.find((team: any) => String(team.id) === String(winnerId))?.name ||
				null
			);
		}
		return null;
	};

	if (bracket.isDualBracket) {
		if (bracket.grandFinal) {
			return findName(bracket.grandFinal) || 'No winner';
		}
		const finalA = [...(bracket.matchesA || [])]
			.sort((a: any, b: any) => (b.round ?? 0) - (a.round ?? 0))
			.find((m: any) => !m.nextMatchId || m.round === bracket.numRoundsA);
		const finalB = [...(bracket.matchesB || [])]
			.sort((a: any, b: any) => (b.round ?? 0) - (a.round ?? 0))
			.find((m: any) => !m.nextMatchId || m.round === bracket.numRoundsB);
		const winA = findName(finalA);
		const winB = findName(finalB);
		if (!winA && !winB) return 'No winner';
		return `A: ${winA || 'No winner'} · B: ${winB || 'No winner'}`;
	}

	if (bracket.isDoubleElimination) {
		return findName(bracket.grandFinal) || 'No winner';
	}

	const final = (bracket.matches || []).find((match: any) => !match.nextMatchId);
	return findName(final) || 'No winner';
}

function getHistoryRoundCount(state: TournamentState): number {
	if (state.format === 'bracket') {
		const bracket: any = state.bracket;
		if (!bracket) return 0;
		if (bracket.isDualBracket) {
			return Math.max(
				bracket.numRoundsA || 0,
				bracket.numRoundsB || 0,
				bracket.grandFinal?.round || 0,
				0
			);
		}
		if (bracket.isDoubleElimination) {
			return Math.max(
				...(bracket.winnersMatches || []).map((m: any) => m.round || 0),
				...(bracket.losersMatches || []).map((m: any) => m.round || 0),
				bracket.grandFinal?.round || 0,
				0
			);
		}
		return Math.max(...(bracket.matches || []).map((match: any) => match.round || 0), 0);
	}

	if (state.format === 'winners-court') {
		const sides = state.winnersCourt?.sides ? Object.values(state.winnersCourt.sides) : [];
		return Math.max(
			...sides.map(
				(side: any) =>
					(side.history?.length ?? 0) + (side.courts?.some((court: any) => court.winner) ? 1 : 0)
			),
			0
		);
	}

	return Array.isArray(state.schedule) ? state.schedule.filter((round) => round.completed).length : 0;
}

function getHistoryWinner(state: TournamentState): string {
	if (usesIndividualStandings(state.format)) {
		const standings = rankedStandings({
			format: state.format,
			leaderboard: state.leaderboard || [],
			rankingCriteria: state.rankingCriteria
		});
		return (
			standings
				.filter((p) => p.currentRank === 1 && hasMatchResult(p))
				.map((p) => p.name)
				.join(' & ') || 'No winner'
		);
	}
	if (state.format === 'team' || state.format === 'teamMexicano') {
		const sorted = sortLeaderboard(
			(state.leaderboard || []).filter((p) => hasMatchResult(p)),
			state.rankingCriteria
		);
		if (!sorted.length) return 'No winner';
		const top = sorted[0];
		const criteria = state.rankingCriteria || 'points';
		const tied = sorted.filter(
			(p) =>
				rankingValue(p, criteria) === rankingValue(top, criteria) &&
				(p.points ?? 0) === (top.points ?? 0) &&
				(p.wins ?? 0) === (top.wins ?? 0) &&
				(p.draws ?? 0) === (top.draws ?? 0) &&
				(p.pointsLost ?? 0) === (top.pointsLost ?? 0)
		);
		return tied.map((p) => p.name).join(' & ') || 'No winner';
	}
	if (state.format === 'division') {
		const leaders = rankDivisionTeams(state.leaderboard || [], state.tiebreaker).filter(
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
	if (state.format === 'bracket') return resolveBracketWinnerName(state.bracket);
	return 'No winner';
}

function isValidHistoryItem(item: unknown): item is HistoryItem {
	return Boolean(
		item &&
			typeof item === 'object' &&
			typeof (item as HistoryItem).id === 'string' &&
			(item as HistoryItem).summary &&
			typeof (item as HistoryItem).summary === 'object' &&
			(item as HistoryItem).data &&
			typeof (item as HistoryItem).data === 'object' &&
			typeof (item as HistoryItem).data.format === 'string'
	);
}

/**
 * Get all past tournaments.
 */
export function getHistory(): HistoryItem[] {
	const raw = StorageService.getItem<unknown>(HISTORY_KEY, []);
	if (!Array.isArray(raw)) return [];
	return raw.filter(isValidHistoryItem).map((item) => {
		const shouldRecompute =
			item.data.format === 'division' ||
			item.data.format === 'bracket' ||
			item.data.format === 'team' ||
			item.data.format === 'teamMexicano' ||
			usesIndividualStandings(item.data.format);
		if (!shouldRecompute) return item;
		if (item.data.format !== 'bracket' && !Array.isArray(item.data.leaderboard)) return item;
		return {
			...item,
			summary: {
				...item.summary,
				winner: getHistoryWinner(item.data),
				roundCount: getHistoryRoundCount(item.data)
			}
		};
	});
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
	const existing = getHistory();
	const sanitizedData = JSON.parse(JSON.stringify(stateSnapshot)) as TournamentState;
	delete (sanitizedData as any).ui;
	delete (sanitizedData as any).historyData;
	delete (sanitizedData as any).namingDrafts;

	const nowIso = new Date().toISOString();
	const record: HistoryItem = {
		id: createId(),
		savedAt: nowIso,
		summary: {
			date: nowIso,
			name: sanitizedData.tournamentName || '',
			notes: sanitizedData.tournamentNotes || '',
			format: sanitizedData.format,
			winner: getHistoryWinner(sanitizedData),
			playerCount: Array.isArray(sanitizedData.players) ? sanitizedData.players.length : 0,
			roundCount: getHistoryRoundCount(sanitizedData)
		},
		data: sanitizedData
	};

	const deduped = sanitizedData.tournamentId
		? existing.filter((item) => item.data?.tournamentId !== sanitizedData.tournamentId)
		: existing;

	const nextHistory = [record, ...deduped].slice(0, MAX_HISTORY_ITEMS);

	if (!StorageService.setItem(HISTORY_KEY, nextHistory)) {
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
	return StorageService.setItem(HISTORY_KEY, history);
}

/**
 * Clear all history.
 */
export function clearAllHistory(): void {
	StorageService.removeItem(HISTORY_KEY);
}
