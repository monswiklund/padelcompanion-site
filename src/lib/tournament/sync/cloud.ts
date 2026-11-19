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

	let response: Response;
	try {
		response = await fetch(`${apiBase}${path}`, {
			...init,
			headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) }
		});
	} catch {
		throw new Error(
			'Could not connect. Your tournament is saved on this device. Try again when online.'
		);
	}

	if (!response.ok) {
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
		return createTournamentSnapshot(state);
	},

	restoreState(snapshot: TournamentSnapshot): Partial<TournamentState> {
		return restoreTournamentStateFromSnapshot(snapshot);
	},

	parseSnapshot(input: string | TournamentSnapshot): TournamentSnapshot {
		return parseTournamentSnapshot(input);
	},

	async createSession(state: TournamentState): Promise<TournamentSessionSummary> {
		const snapshot = createTournamentSnapshot(state);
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
		const snapshot = createTournamentSnapshot(state);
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

	async getSession(shareCode: string): Promise<TournamentSnapshot> {
		const response = await request<TournamentSessionResponse>(
			`/tournament-sessions/${encodeURIComponent(shareCode)}`,
			undefined
		);
		return parseTournamentSnapshot(response.snapshot);
	}
};
