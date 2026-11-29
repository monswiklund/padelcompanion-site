import type { ScoreReport } from '../scoring/playerReports';
import { normalizeTournamentState } from '../core/normalization';
import {
	createTournamentSnapshot,
	parseTournamentSnapshot,
	restoreTournamentStateFromSnapshot,
	type TournamentSnapshot
} from './snapshot';
import type { TournamentState } from '../core/state';

const DEFAULT_API_BASE = '/api';

export interface TournamentSessionResponse {
	id: string;
	shareCode: string;
	editToken?: string;
	updatedAt: string;
	snapshot: TournamentSnapshot;
}

export interface TournamentSessionSummary {
	id: string;
	shareCode: string;
	editToken?: string;
	updatedAt: string;
}

function getApiBase(): string | null {
	const envBase = import.meta.env.VITE_TOURNAMENT_SYNC_API_BASE;
	if (typeof envBase === 'string' && envBase.trim()) {
		return envBase.trim().replace(/\/$/, '');
	}

	if (typeof window !== 'undefined') {
		const hostname = window.location.hostname;
		if (hostname === 'padelcompanion.se' || hostname === 'www.padelcompanion.se') {
			return 'https://api.padelcompanion.se/api';
		}
	}

	return DEFAULT_API_BASE;
}

class SyncRequestError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
	}
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const apiBase = getApiBase();
	if (!apiBase) {
		throw new Error('Tournament sync API is not configured');
	}

	const isGet = !init?.method || init.method.toUpperCase() === 'GET';
	const timeoutSignal =
		typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
			? AbortSignal.timeout(12000)
			: undefined;
	const signal =
		init?.signal && timeoutSignal && typeof AbortSignal.any === 'function'
			? AbortSignal.any([init.signal, timeoutSignal])
			: (init?.signal ?? timeoutSignal);

	let response: Response;
	try {
		response = await fetch(`${apiBase}${path}`, {
			...init,
			...(isGet ? { cache: 'no-store' as RequestCache } : {}),
			...(signal ? { signal } : {}),
			headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) }
		});
	} catch {
		if (path.endsWith('/reports'))
			throw new Error('Could not confirm the report. Try again when online.');
		if (!init?.method || init.method === 'GET')
			throw new Error('Could not connect to the tournament.');
		throw new Error(
			'Could not connect. Your tournament is saved on this device. Try again when online.'
		);
	}

	if (!response.ok) {
		if (path.endsWith('/reports')) {
			const detail = await response.json().catch(() => null);
			throw new SyncRequestError(
				response.status,
				detail?.error || 'Could not confirm the result. Try again.'
			);
		}
		const message =
			response.status === 404
				? 'Tournament code not found.'
				: response.status === 403
					? 'This tournament cannot be updated from this device.'
					: 'Tournament sync failed. Please try again.';
		throw new SyncRequestError(response.status, message);
	}

	return (await response.json()) as T;
}

export const CloudService = {
	isConfigured(): boolean {
		return getApiBase() !== null;
	},

	createSnapshot(state: TournamentState): TournamentSnapshot {
		return createTournamentSnapshot(state, { shared: true });
	},

	restoreState(snapshot: TournamentSnapshot): Partial<TournamentState> {
		const restored = restoreTournamentStateFromSnapshot(snapshot);
		try {
			return normalizeTournamentState(restored as TournamentState);
		} catch (error) {
			console.warn('[CloudService] Failed to normalize restored state:', error);
			return restored;
		}
	},

	parseSnapshot(input: string | TournamentSnapshot): TournamentSnapshot {
		return parseTournamentSnapshot(input);
	},

	async createSession(state: TournamentState): Promise<TournamentSessionSummary> {
		const snapshot = createTournamentSnapshot(state, { shared: true });
		const response = await request<TournamentSessionResponse>('/tournament-sessions', {
			method: 'POST',
			body: JSON.stringify({ snapshot })
		});

		return {
			id: response.id,
			shareCode: response.shareCode,
			editToken: response.editToken,
			updatedAt: response.updatedAt
		};
	},

	async updateSession(
		sessionId: string,
		editToken: string,
		state: TournamentState
	): Promise<TournamentSessionSummary> {
		const snapshot = createTournamentSnapshot(state, { shared: true });
		const response = await request<TournamentSessionResponse>(
			`/tournament-sessions/${encodeURIComponent(sessionId)}/snapshot`,
			{
				method: 'PUT',
				headers: {
					'X-Session-Token': editToken
				},
				body: JSON.stringify({ snapshot })
			}
		);

		return {
			id: response.id,
			shareCode: response.shareCode,
			editToken: response.editToken,
			updatedAt: response.updatedAt
		};
	},

	async matchesLegacySession(
		shareCode: string,
		sessionId: string,
		startedAt: number
	): Promise<boolean> {
		try {
			const session = await request<TournamentSessionResponse>(
				`/tournament-sessions/${encodeURIComponent(shareCode)}`
			);
			return session.id === sessionId && session.snapshot?.state?.sessionStartedAt === startedAt;
		} catch (error) {
			if (error instanceof SyncRequestError && error.status === 404) return false;
			throw error;
		}
	},

	getReports(code: string) {
		return request<ScoreReport[]>(`/tournament-sessions/${encodeURIComponent(code)}/reports`);
	},

	reportScore(code: string, report: ScoreReport) {
		return request(`/tournament-sessions/${encodeURIComponent(code)}/reports`, {
			method: 'POST',
			body: JSON.stringify(report)
		});
	},

	async getSession(shareCode: string): Promise<TournamentSnapshot> {
		const response = await request<TournamentSessionResponse>(
			`/tournament-sessions/${encodeURIComponent(shareCode)}`
		);
		return parseTournamentSnapshot(response.snapshot);
	}
};
