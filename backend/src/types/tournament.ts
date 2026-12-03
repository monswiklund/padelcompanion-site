import type { ScoreReport } from '../../../src/lib/tournament/scoring/playerReports.ts';

export interface Player {
	id: string | number;
	name: string;
	points?: number;
	wins?: number;
	losses?: number;
	draws?: number;
	pointsLost?: number;
	played?: number;
	byeCount?: number;
	matchPoints?: number;
	playedWith?: (string | number)[];
	playedAgainst?: (string | number)[];
	lockedCourt?: number;
	isBye?: boolean;
	division?: string;
	divisionId?: string;
}

export interface PreferredPartner {
	id?: string | number;
	player1Id: string | number;
	player2Id: string | number;
}

export interface ScheduleMatch {
	court: number;
	team1: Player[];
	team2: Player[];
	score1?: number | null;
	score2?: number | null;
}

export interface Round {
	qualifierChoices?: (string | number)[];
	number: number;
	name?: string;
	completed?: boolean;
	matches: ScheduleMatch[];
	byes?: Player[];
}

export interface DivisionConfig {
	id: string;
	name: string;
	courts?: number;
	color?: string;
	order?: number;
}

export interface TimerState {
	remainingSeconds: number;
	isRunning: boolean;
	duration: number;
	status: 'idle' | 'running' | 'paused' | 'finished';
	endsAt?: number | null;
}

export interface Match {
	id: string | number;
	players: (string | number)[];
	score?: [number, number];
	court?: number;
	round?: number;
}

export type TournamentSessionStatus = 'draft' | 'active' | 'completed' | 'archived';

export interface TournamentSnapshotMetadata {
	name: string;
	format: TournamentFormat;
	playerCount: number;
	currentRound: number;
	status: TournamentSessionStatus;
}

export interface TournamentSnapshot {
	version?: number;
	format: TournamentFormat;
	players: Player[];
	courts?: number;
	scoringMode?: string;
	pointsPerMatch?: number;
	rankingCriteria?: string;
	tiebreaker?: 'difference' | 'most_won' | 'shared';
	courtFormat?: string;
	customCourtNames?: string[];
	divisionCourtNames?: Record<string, string[]>;
	divisions?: DivisionConfig[];
	divisionCourts?: number;
	maxCourts?: number;
	maxRepeats?: number;
	pairingStrategy?: string;
	strictStrategy?: boolean;
	preferredPartners?: PreferredPartner[];
	manualByes?: (string | number)[];
	hideLeaderboard?: boolean;
	showPositionChanges?: boolean;
	allowPlayerReports?: boolean;
	isLocked?: boolean;
	allowCourtChange?: boolean;
	tournamentName?: string;
	tournamentNotes?: string;
	schedule?: Round[];
	currentRound?: number;
	roundStartedAt?: number | null;
	sessionStartedAt?: number | null;
	completedAt?: number | null;
	leaderboard?: Player[];
	allRounds?: Round[] | null;
	originalAllRounds?: Round[] | null;
	timer?: TimerState;
	bracket?: Record<string, unknown> | null;
	winnersCourt?: Record<string, unknown> | null;
	matches?: Match[];
	settings?: Record<string, unknown>;
	[key: string]: unknown;
}

export interface TournamentSnapshotEnvelope {
	snapshotSchemaVersion: number;
	exportedAt: string;
	metadata?: TournamentSnapshotMetadata;
	state: TournamentSnapshot;
}

export type StoredTournamentSnapshot = (TournamentSnapshot | TournamentSnapshotEnvelope) & {
	playerReports?: ScoreReport[];
};

export interface TournamentSession {
	id: string;
	shareCode: string;
	editToken: string;
	snapshot: StoredTournamentSnapshot;
	createdAt: string;
	updatedAt: string;
	version?: number;
	expiresAt?: string;
	lastIp?: string;
}

export type PublicTournamentSession = Omit<
	TournamentSession,
	'editToken' | 'lastIp' | 'version' | 'expiresAt'
>;

export type SessionWriteResponse = Omit<TournamentSession, 'lastIp' | 'version' | 'expiresAt'>;

export const TOURNAMENT_FORMATS = [
	'americano',
	'mexicano',
	'team',
	'teamMexicano',
	'division',
	'bracket',
	'winners-court'
] as const;

export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];
