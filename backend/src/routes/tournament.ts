import { expandRoundByes } from '../../../src/lib/tournament/sync/roundByes.ts';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
	canReport,
	currentReportingMatches,
	playsMatch,
	reportError,
	type ReportingState,
	type ScoreReport
} from '../../../src/lib/tournament/scoring/playerReports.ts';
import { createSessionWithRetry, getSessionStore } from '../services/sessionStore.ts';
import {
	TOURNAMENT_FORMATS,
	type Player,
	type PublicTournamentSession,
	type SessionWriteResponse,
	type StoredTournamentSnapshot,
	type TournamentSession,
	type TournamentSnapshot
} from '../types/tournament.ts';
import { getClientIp } from '../utils/clientIp.ts';

const MAX_CAS_ATTEMPTS = 8;
const MAX_SCORE_VALUE = 999;

// Older clients and stored sessions may contain ratings anywhere a player was copied.
function publicSnapshot(
	snapshot: StoredTournamentSnapshot,
	compactByes = true
): StoredTournamentSnapshot {
	const result: StoredTournamentSnapshot = JSON.parse(
		JSON.stringify(snapshot, (key, value) => (key === 'skill' ? undefined : value))
	);
	return clientSnapshot(result, compactByes);
}

function clientSnapshot(
	snapshot: StoredTournamentSnapshot,
	compactByes: boolean
): StoredTournamentSnapshot {
	if (compactByes) return snapshot;
	if (isSnapshotEnvelope(snapshot)) return { ...snapshot, state: expandRoundByes(snapshot.state) };
	return expandRoundByes(snapshot);
}

function toSessionWriteResponse(
	session: TournamentSession,
	compactByes = false
): SessionWriteResponse {
	return {
		id: session.id,
		shareCode: session.shareCode,
		editToken: session.editToken,
		snapshot: clientSnapshot(session.snapshot, compactByes),
		createdAt: session.createdAt,
		updatedAt: session.updatedAt
	};
}

function toPublicSession(session: TournamentSession, compactByes = false): PublicTournamentSession {
	return {
		id: session.id,
		shareCode: session.shareCode,
		snapshot: publicSnapshot(session.snapshot, compactByes),
		createdAt: session.createdAt,
		updatedAt: session.updatedAt
	};
}

function tokensMatch(expected: string, provided: string): boolean {
	if (!expected || !provided) return false;
	const expectedDigest = crypto.createHash('sha256').update(expected).digest();
	const providedDigest = crypto.createHash('sha256').update(provided).digest();
	return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export async function handleCreateSession(
	req: IncomingMessage,
	res: ServerResponse,
	body: unknown
) {
	const snapshot = unwrapSnapshot(body);
	if (!isValidSnapshot(snapshot)) {
		res.statusCode = 400;
		return { error: 'Invalid tournament snapshot' };
	}

	const store = getSessionStore();
	const initial = publicSnapshot(snapshot);
	delete initial.playerReports;
	const session = await createSessionWithRetry(store, initial, getClientIp(req));

	res.statusCode = 201;
	return toSessionWriteResponse(session, req.headers['x-compact-byes'] === '1');
}

export async function handleGetSession(
	code: string,
	compactByes = false
): Promise<PublicTournamentSession | null> {
	const store = getSessionStore();
	const session = await store.getSessionByShareCode(code);

	if (!session) return null;

	return toPublicSession(session, compactByes);
}

export async function handleUpdateSession(
	id: string,
	token: string,
	body: unknown,
	ip?: string,
	compactByes = false
) {
	const store = getSessionStore();
	const snapshot = unwrapSnapshot(body);

	for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt++) {
		const session = await store.getSession(id);
		if (!session) return { status: 404, error: 'Session not found' };
		if (!session.editToken || !token || !tokensMatch(session.editToken, token)) {
			return { status: 403, error: 'Invalid edit token' };
		}
		if (!isValidSnapshot(snapshot)) return { status: 400, error: 'Invalid snapshot format' };

		const next = publicSnapshot(snapshot);
		delete next.playerReports;
		if (session.snapshot.playerReports?.length) {
			const open = reportingMatches(next).filter(canReport);
			next.playerReports = session.snapshot.playerReports.filter((report) =>
				open.some((m) => m.key === report.key && !reportError(m, report))
			);
		}
		const updated: TournamentSession = {
			...session,
			snapshot: next,
			updatedAt: new Date().toISOString(),
			lastIp: ip
		};
		if (await store.replaceSession(session, updated)) {
			return { status: 200, data: toSessionWriteResponse(updated, compactByes) };
		}
	}

	return { status: 409, error: 'Session update conflict, please retry' };
}

function getSnapshotState(snapshot: StoredTournamentSnapshot): TournamentSnapshot {
	return isSnapshotEnvelope(snapshot) ? snapshot.state : snapshot;
}

function reportingMatches(snapshot: StoredTournamentSnapshot) {
	return currentReportingMatches(getSnapshotState(snapshot) as ReportingState);
}

export async function handleReports(code: string, body?: unknown) {
	const store = getSessionStore();

	for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt++) {
		const session = await store.getSessionByShareCode(code);
		if (!session) return { status: 404, data: { error: 'Tournament code not found.' } };
		const reports = session.snapshot.playerReports ?? [];
		if (body === undefined) return { status: 200, data: reports };

		const state = getSnapshotState(session.snapshot);
		if (state.allowPlayerReports === false) {
			return {
				status: 403,
				data: { error: 'Player score reporting is disabled by the organizer.' }
			};
		}

		const input = body as Partial<ScoreReport> | null;
		const hasValidPlayerId =
			input != null &&
			((typeof input.playerId === 'string' && input.playerId.trim().length > 0) ||
				(typeof input.playerId === 'number' && Number.isFinite(input.playerId)));

		if (
			!input ||
			typeof input.key !== 'string' ||
			!hasValidPlayerId ||
			typeof input.score1 !== 'number' ||
			typeof input.score2 !== 'number'
		) {
			return { status: 400, data: { error: 'Select your name and enter a result.' } };
		}

		const key = input.key;
		const playerId = String(input.playerId).trim();
		const { score1, score2 } = input;

		const match = reportingMatches(session.snapshot).find((m) => m.key === key);
		if (!match) return { status: 409, data: { error: 'This match is no longer open.' } };
		if (!playsMatch(match, playerId)) {
			return { status: 403, data: { error: 'Choose a player in this match.' } };
		}

		if (
			!Number.isSafeInteger(score1) ||
			!Number.isSafeInteger(score2) ||
			score1 < 0 ||
			score2 < 0 ||
			score1 > MAX_SCORE_VALUE ||
			score2 > MAX_SCORE_VALUE
		) {
			return {
				status: 422,
				data: { error: `Scores must be whole numbers between 0 and ${MAX_SCORE_VALUE}.` }
			};
		}

		const report: ScoreReport = { key, playerId, score1, score2 };
		const error = reportError(match, report);
		if (error) return { status: 422, data: { error } };

		const existing = reports.find((r) => r.key === key);
		if (existing || !canReport(match)) {
			const recorded = existing ?? match;
			if (score1 === recorded.score1 && score2 === recorded.score2) {
				return { status: 200, data: { saved: true } };
			}
			return {
				status: 409,
				data: { error: 'A result has already been entered. Ask the organizer to correct it.' }
			};
		}

		const snapshot = { ...session.snapshot, playerReports: [...reports, report] };
		if (
			await store.replaceSession(session, {
				...session,
				snapshot,
				updatedAt: new Date().toISOString()
			})
		) {
			return { status: 201, data: { saved: true } };
		}
	}

	return {
		status: 409,
		data: { error: 'Could not save report due to a concurrent update. Please try again.' }
	};
}

function unwrapSnapshot(body: unknown): unknown {
	if (!body || typeof body !== 'object') return body;
	const candidate = body as { snapshot?: unknown };
	return candidate.snapshot ?? body;
}

function isValidSnapshot(s: unknown): s is StoredTournamentSnapshot {
	if (isSnapshotEnvelope(s)) return isValidSnapshotState(s.state);
	return isValidSnapshotState(s);
}

function isSnapshotEnvelope(s: unknown): s is { state: TournamentSnapshot } {
	return !!s && typeof s === 'object' && 'state' in s;
}

function isValidSnapshotState(s: unknown): s is TournamentSnapshot {
	if (!s || typeof s !== 'object') return false;
	const snapshot = s as Partial<TournamentSnapshot>;
	if (
		typeof snapshot.format !== 'string' ||
		!TOURNAMENT_FORMATS.includes(snapshot.format as (typeof TOURNAMENT_FORMATS)[number])
	) {
		return false;
	}
	if (!Array.isArray(snapshot.players)) return false;
	if (!snapshot.players.every(isValidPlayer)) return false;
	// Validate compact input without allocating the implied rest lists.
	expandRoundByes(snapshot as TournamentSnapshot, false);
	return true;
}

function isValidPlayer(player: unknown): player is Player {
	if (!player || typeof player !== 'object') return false;
	const candidate = player as Partial<Player>;
	const hasValidId =
		(typeof candidate.id === 'string' && candidate.id.length > 0) ||
		(typeof candidate.id === 'number' && Number.isFinite(candidate.id));
	return hasValidId && typeof candidate.name === 'string' && candidate.name.trim().length > 0;
}
