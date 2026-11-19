import { StorageService } from '$lib/shared/storage';
import type { TournamentState as SavedTournament } from '$lib/stores/tournament.svelte';
import type { TournamentState } from './core/state';

type RoutedTournamentState = Partial<Pick<TournamentState, 'format' | 'winnersCourt' | 'bracket'>>;

const LAST_TOURNAMENT_ROUTE_KEY = 'last-tournament-route';

const TOURNAMENT_ROUTES = new Set([
	'/tournament/generator',
	'/tournament/generator/',
	'/tournament/division',
	'/tournament/division/',
	'/tournament/bracket',
	'/tournament/bracket/',
	'/tournament/winners-court',
	'/tournament/winners-court/'
]);

export function getTournamentRoute(state: RoutedTournamentState): string {
	if (state.winnersCourt) {
		return '/tournament/winners-court/';
	}

	if (state.bracket) {
		return '/tournament/bracket/';
	}

	if (state.format === 'division') {
		return '/tournament/division/';
	}

	return '/tournament/generator/';
}

export function buildTournamentShareUrl(shareCode: string): string {
	const normalizedCode = shareCode.trim().toUpperCase();
	if (!normalizedCode) return '';

	if (typeof window === 'undefined') {
		return `/tournament/session/${encodeURIComponent(normalizedCode)}/`;
	}

	return `${window.location.origin}/tournament/session/${encodeURIComponent(normalizedCode)}/`;
}

export function isRememberedTournamentRoute(pathname: string): boolean {
	return TOURNAMENT_ROUTES.has(pathname);
}

export function rememberTournamentRoute(pathname: string): void {
	if (typeof window === 'undefined' || !isRememberedTournamentRoute(pathname)) {
		return;
	}

	window.localStorage.setItem(LAST_TOURNAMENT_ROUTE_KEY, pathname);
}

export function getLastTournamentRoute(): string {
	if (typeof window === 'undefined') {
		return '/tournament/generator/';
	}

	const storedRoute = window.localStorage.getItem(LAST_TOURNAMENT_ROUTE_KEY);
	return storedRoute && isRememberedTournamentRoute(storedRoute)
		? storedRoute
		: '/tournament/generator/';
}

export function getTournamentStorageKey(format: string) {
	return ['division', 'bracket', 'winners-court'].includes(format)
		? `tournament-state-${format}`
		: 'tournament-state';
}

export const tournamentFormatNames: Record<SavedTournament['format'], string> = {
	americano: 'Americano',
	mexicano: 'Mexicano',
	team: 'Team Americano',
	teamMexicano: 'Team Mexicano',
	bracket: 'Bracket',
	division: 'Division',
	'winners-court': 'Winners Court'
};

export function activeTournamentName(name: string | undefined, format: SavedTournament['format']) {
	const label = tournamentFormatNames[format] ?? 'Tournament';
	const entered = name?.trim();
	return !entered || entered === label + ' Setup' ? label + ' tournament' : entered;
}

export function getResumableTournament() {
	const preferred = (
		typeof window !== 'undefined' ? window.localStorage.getItem(LAST_TOURNAMENT_ROUTE_KEY) : null
	)?.replace(/\/$/, '');
	const sessions = ['generator', 'division', 'bracket', 'winners-court'].flatMap((section) => {
		const state = StorageService.getItem<Partial<SavedTournament>>(
			getTournamentStorageKey(section)
		);
		if (!state?.isLocked || state.completedAt) return [];
		const round = Array.isArray(state.schedule) ? state.schedule.at(-1) : null;
		const formatName = tournamentFormatNames[state.format ?? 'americano'];
		const poolRounds = Object.values(state.winnersCourt?.sides ?? {}).map(
			(side) => (side as { round: number }).round
		);
		const poolRound =
			poolRounds.length && poolRounds.every((n) => n === poolRounds[0]) ? poolRounds[0] : null;
		const detail = round
			? round.name || `Round ${round.number}`
			: poolRound
				? `Round ${poolRound}`
				: formatName;
		return [
			{
				href: `/tournament/${section}`,
				name: activeTournamentName(state.tournamentName, state.format ?? 'americano'),
				detail,
				started: state.sessionStartedAt ?? 0
			}
		];
	});
	return (
		sessions.find((session) => session.href === preferred) ??
		sessions.sort((a, b) => b.started - a.started).at(0) ??
		null
	);
}
