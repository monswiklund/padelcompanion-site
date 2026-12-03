import { expandRoundByes } from './roundByes';
import { repairSavedDraw } from '../core/normalization';
import type { TournamentState } from '../core/state';

export const TOURNAMENT_SNAPSHOT_SCHEMA_VERSION = 2;

export type TournamentSessionStatus = 'draft' | 'active' | 'completed' | 'archived';

export interface TournamentSnapshotMetadata {
	name: string;
	format: TournamentState['format'];
	playerCount: number;
	currentRound: number;
	status: TournamentSessionStatus;
}

export interface TournamentSnapshot {
	playerReports?: import('../scoring/playerReports').ScoreReport[];
	snapshotSchemaVersion: number;
	exportedAt: string;
	metadata: TournamentSnapshotMetadata;
	state: ServerRelevantState;
}

interface LegacyTournamentExport {
	name?: string;
	format?: TournamentState['format'];
	players?: TournamentState['players'];
	schedule?: TournamentState['schedule'];
	leaderboard?: TournamentState['leaderboard'];
	exportedAt?: string;
}

type ServerRelevantState = {
	[Key in keyof TournamentState as Key extends 'ui' | 'historyData'
		? never
		: Key]: TournamentState[Key];
};

function deepClone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function inferTournamentStatus(
	state: Pick<TournamentState, 'format' | 'schedule' | 'isLocked' | 'winnersCourt'> & {
		completedAt?: number | null;
		bracket?: unknown;
	}
): TournamentSessionStatus {
	if (state.completedAt) return 'completed';
	if (state.format === 'bracket') {
		return state.bracket && state.isLocked ? 'active' : 'draft';
	}
	if (state.format === 'winners-court') {
		const winnersCourtSides = state.winnersCourt?.sides
			? Object.keys(state.winnersCourt.sides).length
			: 0;
		return winnersCourtSides > 0 ? 'active' : 'draft';
	}
	if (!state.schedule.length) return 'draft';

	const hasIncompleteRound = state.schedule.some((round: any) => !round.completed);
	if (hasIncompleteRound || state.isLocked) return 'active';

	return 'completed';
}

export function sanitizeTournamentStateForSync(
	state: TournamentState,
	shared = true
): ServerRelevantState {
	// Players are also embedded in matches, byes and setup drafts.
	const cloned = shared
		? JSON.parse(JSON.stringify(state, (key, value) => (key === 'skill' ? undefined : value)))
		: deepClone(state);

	delete (cloned as any).ui;
	delete (cloned as any).historyData;
	if (!Array.isArray(cloned.divisions)) cloned.divisions = [];
	if (!isObject(cloned.divisionCourtNames)) cloned.divisionCourtNames = {};
	if (!Array.isArray(cloned.customCourtNames)) cloned.customCourtNames = [];
	if (!cloned.courtFormat) cloned.courtFormat = 'court';
	if (cloned.allowPlayerReports === undefined) cloned.allowPlayerReports = true;
	if (isObject(cloned.timer) && cloned.timer.endsAt === undefined) {
		cloned.timer.endsAt = null;
	}
	return cloned as any;
}

export function extractTournamentSnapshotMetadata(
	state: TournamentState
): TournamentSnapshotMetadata {
	return {
		name: state.tournamentName || '',
		format: state.format,
		playerCount: state.players.length,
		currentRound: state.currentRound,
		status: inferTournamentStatus(state)
	};
}

export function createTournamentSnapshot(
	state: TournamentState,
	options?: { shared: boolean }
): TournamentSnapshot {
	return {
		snapshotSchemaVersion: TOURNAMENT_SNAPSHOT_SCHEMA_VERSION,
		exportedAt: new Date().toISOString(),
		metadata: extractTournamentSnapshotMetadata(state),
		state: sanitizeTournamentStateForSync(state, options?.shared === true)
	};
}

export function restoreTournamentStateFromSnapshot(
	snapshot: TournamentSnapshot
): Partial<TournamentState> {
	const state = expandRoundByes(deepClone(snapshot.state));
	if (!Array.isArray(state.divisions)) state.divisions = [];
	if (!isObject(state.divisionCourtNames)) state.divisionCourtNames = {};
	if (!Array.isArray(state.customCourtNames)) state.customCourtNames = [];
	if (!state.courtFormat) state.courtFormat = 'court';
	if ((state as any).allowPlayerReports === undefined) (state as any).allowPlayerReports = true;
	if (isObject((state as any).timer) && (state as any).timer.endsAt === undefined) {
		(state as any).timer.endsAt = null;
	}
	repairSavedDraw(state);
	return state;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validPlayer(value: unknown): boolean {
	if (!isObject(value)) return false;
	return (
		(typeof value.id === 'string' || typeof value.id === 'number') &&
		typeof value.name === 'string' &&
		!!value.name.trim()
	);
}
function validRound(value: unknown): boolean {
	if (!isObject(value) || !Array.isArray(value.matches)) return false;
	if (
		value.qualifierChoices != null &&
		(!Array.isArray(value.qualifierChoices) ||
			!value.qualifierChoices.every((id) => typeof id === 'string' || typeof id === 'number'))
	)
		return false;
	if (value.byes != null && (!Array.isArray(value.byes) || !value.byes.every(validPlayer)))
		return false;
	return value.matches.every(
		(match) =>
			isObject(match) &&
			Array.isArray(match.team1) &&
			match.team1.every(validPlayer) &&
			Array.isArray(match.team2) &&
			match.team2.every(validPlayer) &&
			Number.isInteger(match.court) &&
			Number(match.court) > 0 &&
			[match.score1, match.score2].every(
				(score) =>
					score == null || (typeof score === 'number' && Number.isInteger(score) && score >= 0)
			)
	);
}
function validWinnersCourt(value: unknown): boolean {
	return (
		isObject(value) &&
		Array.isArray(value.team1) &&
		value.team1.every(validPlayer) &&
		Array.isArray(value.team2) &&
		value.team2.every(validPlayer)
	);
}
function validBracketMatch(match: unknown): boolean {
	return (
		isObject(match) &&
		Number.isInteger(match.id) &&
		Number.isInteger(match.round) &&
		Number(match.round) > 0 &&
		[match.score1, match.score2].every(
			(score) =>
				score == null || (typeof score === 'number' && Number.isInteger(score) && score >= 0)
		)
	);
}
function validBracket(bracket: unknown): boolean {
	if (!isObject(bracket)) return false;
	if (!Array.isArray(bracket.teams) || !bracket.teams.every(validPlayer)) return false;

	if (bracket.isDualBracket === true) {
		if (!Array.isArray(bracket.matchesA) || !bracket.matchesA.every(validBracketMatch))
			return false;
		if (!Array.isArray(bracket.matchesB) || !bracket.matchesB.every(validBracketMatch))
			return false;
		if (
			!Number.isInteger(bracket.numRoundsA) ||
			Number(bracket.numRoundsA) < 0 ||
			!Number.isInteger(bracket.numRoundsB) ||
			Number(bracket.numRoundsB) < 0
		)
			return false;
		if (
			bracket.matches != null &&
			(!Array.isArray(bracket.matches) || !bracket.matches.every(validBracketMatch))
		)
			return false;
		if (bracket.grandFinal != null && !validBracketMatch(bracket.grandFinal)) return false;
		if (
			bracket.teamsA != null &&
			(!Array.isArray(bracket.teamsA) || !bracket.teamsA.every(validPlayer))
		)
			return false;
		if (
			bracket.teamsB != null &&
			(!Array.isArray(bracket.teamsB) || !bracket.teamsB.every(validPlayer))
		)
			return false;
		return true;
	}

	if (bracket.isDoubleElimination === true) {
		if (!Array.isArray(bracket.winnersMatches) || !bracket.winnersMatches.every(validBracketMatch))
			return false;
		if (!Array.isArray(bracket.losersMatches) || !bracket.losersMatches.every(validBracketMatch))
			return false;
		if (bracket.grandFinal != null && !validBracketMatch(bracket.grandFinal)) return false;
		return true;
	}

	return (
		Array.isArray(bracket.matches) &&
		Number.isInteger(bracket.numRounds) &&
		Number(bracket.numRounds) >= 0 &&
		Number(bracket.numRounds) <= Math.ceil(Math.log2(Math.max(1, bracket.teams.length))) &&
		bracket.matches.every(validBracketMatch)
	);
}
function validState(value: unknown): boolean {
	if (
		!isObject(value) ||
		![
			'americano',
			'mexicano',
			'team',
			'teamMexicano',
			'division',
			'bracket',
			'winners-court'
		].includes(String(value.format))
	)
		return false;
	if (
		!Array.isArray(value.players) ||
		!value.players.every(validPlayer) ||
		!Array.isArray(value.schedule) ||
		!value.schedule.every(validRound) ||
		!Array.isArray(value.leaderboard) ||
		!value.leaderboard.every(validPlayer)
	)
		return false;
	if (
		value.allRounds != null &&
		(!Array.isArray(value.allRounds) || !value.allRounds.every(validRound))
	)
		return false;
	if (
		value.divisions != null &&
		(!Array.isArray(value.divisions) ||
			!value.divisions.every(
				(d) => isObject(d) && typeof d.id === 'string' && typeof d.name === 'string'
			))
	)
		return false;
	if (value.bracket != null && !validBracket(value.bracket)) return false;
	if (
		value.winnersCourt != null &&
		(!isObject(value.winnersCourt) ||
			!isObject(value.winnersCourt.sides) ||
			!Object.values(value.winnersCourt.sides).every(
				(side) =>
					isObject(side) &&
					Array.isArray(side.courts) &&
					Array.isArray(side.history) &&
					Array.isArray(side.queue) &&
					side.queue.every(validPlayer) &&
					Number.isInteger(side.round) &&
					Number(side.round) > 0 &&
					side.courts.every(validWinnersCourt) &&
					side.history.every(
						(history) =>
							isObject(history) &&
							Array.isArray(history.courts) &&
							history.courts.every(validWinnersCourt)
					)
			))
	)
		return false;
	return true;
}

function isTournamentSnapshot(value: unknown): value is TournamentSnapshot {
	return (
		isObject(value) &&
		(value.snapshotSchemaVersion === 1 ||
			value.snapshotSchemaVersion === TOURNAMENT_SNAPSHOT_SCHEMA_VERSION) &&
		isObject(value.metadata) &&
		validState(value.state)
	);
}

function migrateV1Snapshot(snapshot: TournamentSnapshot): TournamentSnapshot {
	const migrated = deepClone(snapshot);
	migrated.snapshotSchemaVersion = TOURNAMENT_SNAPSHOT_SCHEMA_VERSION;
	const state = migrated.state as any;
	if (!Array.isArray(state.divisions)) state.divisions = [];
	if (!isObject(state.divisionCourtNames)) state.divisionCourtNames = {};
	if (!Array.isArray(state.customCourtNames)) state.customCourtNames = [];
	if (!state.courtFormat) state.courtFormat = 'court';
	if (state.allowPlayerReports === undefined) state.allowPlayerReports = true;
	state.timer = {
		remainingSeconds: 720,
		isRunning: false,
		duration: 12,
		status: 'idle',
		...(isObject(state.timer) ? state.timer : {}),
		endsAt: isObject(state.timer) && state.timer.endsAt !== undefined ? state.timer.endsAt : null
	};
	migrated.metadata = extractTournamentSnapshotMetadata(state);
	return migrated;
}

function isLegacyTournamentExport(value: unknown): value is LegacyTournamentExport {
	return (
		isObject(value) &&
		!('snapshotSchemaVersion' in value) &&
		Array.isArray(value.players) &&
		value.players.every(validPlayer) &&
		Array.isArray(value.schedule) &&
		value.schedule.every(validRound) &&
		(value.leaderboard == null ||
			(Array.isArray(value.leaderboard) && value.leaderboard.every(validPlayer)))
	);
}

export function parseTournamentSnapshot(
	input: string | TournamentSnapshot | LegacyTournamentExport
): TournamentSnapshot {
	const parsed = typeof input === 'string' ? (JSON.parse(input) as unknown) : input;

	if (isTournamentSnapshot(parsed)) {
		return parsed.snapshotSchemaVersion === 1 ? migrateV1Snapshot(parsed) : deepClone(parsed);
	}

	if (isLegacyTournamentExport(parsed)) {
		const partialState = {
			version: 1,
			players: parsed.players ?? [],
			format: parsed.format ?? 'americano',
			courts: 2,
			scoringMode: 'total',
			pointsPerMatch: 24,
			rankingCriteria: 'points',
			courtFormat: 'court',
			customCourtNames: [],
			divisionCourtNames: {},
			maxRepeats: 99,
			pairingStrategy: 'optimal',
			strictStrategy: false,
			preferredPartners: [],
			manualByes: [],
			hideLeaderboard: true,
			showPositionChanges: false,
			gridColumns: 0,
			leaderboardColumns: 1,
			textSize: 100,
			bracketScale: 100,
			isLocked: false,
			allowCourtChange: true,
			allowPlayerReports: true,
			tournamentName: parsed.name ?? '',
			tournamentNotes: '',
			schedule: parsed.schedule ?? [],
			currentRound: parsed.schedule?.length ?? 0,
			roundStartedAt: null,
			sessionStartedAt: null,
			leaderboard: parsed.leaderboard ?? [],
			allRounds: null,
			historyData: [],
			timer: {
				remainingSeconds: 720,
				isRunning: false,
				duration: 12,
				status: 'idle' as const,
				endsAt: null
			},
			winnersCourt: null,
			bracket: null,
			ui: {
				currentRoute: '',
				selectedMatchId: null,
				activeBracketTab: 'A'
			},
			tiebreaker: 'difference' as const,
			divisionCourts: 2,
			divisions: [],
			maxCourts: 2
		} satisfies TournamentState;

		return createTournamentSnapshot(partialState as any);
	}

	throw new Error('Invalid tournament snapshot format');
}
