import { getTournamentStorageKey } from '$lib/tournament/navigation';
import { createId } from '$lib/shared/utils';
import { StorageService } from '$lib/shared/storage';
import { generateMexicanoNextRound, generateTeamMexicanoNextRound } from '$lib/tournament/scoring';
import {
	calculateUpdatedLeaderboard,
	rankedStandings,
	usesIndividualStandings,
	type LeaderboardPlayer
} from '$lib/tournament/scoring/playerStats';
import { scheduleAfterRest } from '$lib/tournament/scoring/manualRest';
import { validateRoundScores } from '$lib/tournament/scoring/scoreValidation';
import {
	generateNextDivisionPlayoffRound,
	qualificationTies,
	validQualifierChoices
} from '$lib/tournament/scoring/playoffGenerator';
import {
	recordCourtResult,
	queueLatePlayer,
	advanceRound,
	clearSide,
	type WinnersCourtState
} from '$lib/tournament/winnersCourt/winnersCourtCore';
import { updateBracketResult as updateGeneratedBracketResult } from '$lib/tournament/bracket/bracketGeneration';
import { normalizeTournamentState, repairSavedDraw } from '$lib/tournament/core/normalization';

// --- Types ---
export interface Player {
	skill?: number;
	id: string;
	name: string;
	lockedCourt?: number | null;
	rotationCredit?: number;
	division?: string;
	divisionId?: string;
}

export interface PreferredPartner {
	id: string;
	player1Id: string;
	player2Id: string;
}

export interface WinnersCourtSetupDraft {
	players: {
		id: string;
		name: string;
		skill: number;
		poolId: string;
	}[];
	poolCount: number;
	isTwist: boolean;
	useSkillLevels: boolean;
	courtCountInput: number | null;
	assignStrategy: 'random' | 'manual';
}

export interface Match {
	court: number;
	team1: Player[];
	team2: Player[];
	score1?: number;
	score2?: number;
	relaxedConstraint?: string;
}

export interface Round {
	qualifierChoices?: (string | number)[];
	number: number;
	name?: string;
	completed?: boolean;
	matches: Match[];
	byes?: Player[];
	durationSeconds?: number;
}

export interface TournamentState {
	balanceByLevel: boolean;
	version: number;
	players: Player[];
	format:
		| 'americano'
		| 'mexicano'
		| 'team'
		| 'teamMexicano'
		| 'division'
		| 'bracket'
		| 'winners-court';
	divisions?: Array<{
		id: string;
		name: string;
		courts: number;
		order: number;
		color?: string;
	}>;
	courts: number;
	scoringMode: 'total' | 'race' | 'time';
	pointsPerMatch: number;
	rankingCriteria: 'points' | 'wins' | 'winRatio' | 'pointRatio';
	courtFormat: 'number' | 'court' | 'custom';
	customCourtNames: string[];
	divisionCourtNames: Record<string, string[]>;
	maxRepeats: number;
	pairingStrategy: 'optimal' | 'oneTwo' | 'oneThree' | 'oneFour';
	strictStrategy: boolean;
	preferredPartners: PreferredPartner[];
	manualByes: string[];
	hideLeaderboard: boolean;
	showPositionChanges: boolean;
	gridColumns: number;
	leaderboardColumns: number;
	textSize: number;
	bracketScale: number;
	isLocked: boolean;
	completedAt: number | null;
	tournamentId?: string;
	allowCourtChange: boolean;
	tournamentName: string;
	tournamentNotes: string;
	schedule: Round[];
	currentRound: number;
	roundStartedAt: number | null;
	sessionStartedAt: number | null;
	leaderboard: any[];
	allRounds: Round[] | null;
	historyData: any[];
	timer: {
		remainingSeconds: number;
		isRunning: boolean;
		duration: number;
		status: 'idle' | 'running' | 'paused' | 'completed';
	};
	winnersCourt: any | null;
	winnersCourtSetup?: WinnersCourtSetupDraft | null;
	bracket: {
		format: string;
		teams: any[];
		matches: any[];
		standings: any[];
		meta: { name: string; notes: string; createdAt: string | null };
		matchesA?: any[];
		matchesB?: any[];
		grandFinal?: any | null;
		numRoundsA?: number;
		numRoundsB?: number;
		numRounds?: number;
		isDualBracket?: boolean;
		teamsA?: any[];
		teamsB?: any[];
	} | null;
	plannedStartTime?: string;
	matchDuration?: number | null;
	bookingMinutes?: number | null;
	minimumMatches?: number | null;
	bracketConfig?: {
		scoreType: string;
		mode: 'teams' | 'players';
		bracketCount?: number;
	};
	ui: {
		currentRoute: string;
		selectedMatchId: string | null;
		activeBracketTab: string;
	};
	tiebreaker?: 'difference' | 'most_won' | 'shared';
	divisionCourts?: number;
	namingDrafts: Record<string, { name: string; notes: string }>;
	[key: string]: any;
}

const DEFAULT_STATE: TournamentState = {
	balanceByLevel: false,
	version: 1,
	players: [],
	format: 'americano',
	divisions: [],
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
	completedAt: null,
	allowCourtChange: true,
	tournamentName: '',
	tournamentNotes: '',
	schedule: [],
	currentRound: 0,
	roundStartedAt: null,
	sessionStartedAt: null,
	leaderboard: [],
	allRounds: null,
	historyData: [],
	timer: {
		remainingSeconds: 720,
		isRunning: false,
		duration: 12,
		status: 'idle'
	},
	winnersCourt: null,
	winnersCourtSetup: null,
	bracket: null,
	tiebreaker: 'difference',
	divisionCourts: 2,
	ui: {
		currentRoute: '',
		selectedMatchId: null,
		activeBracketTab: 'A'
	},
	plannedStartTime: '17:00',
	matchDuration: 15,
	namingDrafts: {
		americano: { name: '', notes: '' },
		mexicano: { name: '', notes: '' },
		team: { name: '', notes: '' },
		teamMexicano: { name: '', notes: '' },
		division: { name: '', notes: '' },
		bracket: { name: '', notes: '' },
		winnersCourt: { name: '', notes: '' }
	}
};

function buildInitialLeaderboard(players: Player[], format: string): LeaderboardPlayer[] {
	return players.map((player, index) => ({
		id: player.id,
		name: player.name,
		division: player.division,
		rotationCredit: player.rotationCredit ?? 0,
		points: 0,
		wins: 0,
		losses: 0,
		draws: 0,
		matchPoints: 0,
		played: 0,
		pointsLost: 0,
		byeCount: 0,
		playedWith: [],
		playedAgainst: [],
		previousRank: usesIndividualStandings(format) ? 1 : index + 1
	}));
}

type RankingSettings = Pick<TournamentState, 'format' | 'rankingCriteria' | 'tiebreaker'>;

function withPreviousRanks(
	leaderboard: LeaderboardPlayer[],
	{ format, rankingCriteria, tiebreaker }: RankingSettings
) {
	const standings = rankedStandings({ leaderboard, format, rankingCriteria, tiebreaker });
	const ranks = new Map(standings.map((player) => [player.id, player.currentRank]));
	return leaderboard.map((player) => ({ ...player, previousRank: ranks.get(player.id) }));
}

function recalculateLeaderboard(
	players: Player[],
	completedRounds: Round[],
	settings: RankingSettings
): LeaderboardPlayer[] {
	let leaderboard = buildInitialLeaderboard(players, settings.format);
	const leagueRounds = completedRounds.filter((r) => !r.name);

	leagueRounds.forEach((round) => {
		leaderboard = calculateUpdatedLeaderboard(
			withPreviousRanks(leaderboard, settings),
			round.matches,
			round.byes || []
		);
	});

	return leaderboard;
}

class TournamentStore {
	// Svelte 5 Runes for reactive states
	state = $state<TournamentState>(DEFAULT_STATE);
	undoStack = $state<TournamentState[]>([]);
	isLoaded = $state(false);

	constructor() {
		this.load();
	}

	initForFormat(
		format:
			| 'americano'
			| 'mexicano'
			| 'team'
			| 'teamMexicano'
			| 'division'
			| 'bracket'
			| 'winners-court'
	) {
		const key = getTournamentStorageKey(format);
		const saved = StorageService.getItem(key) as any;

		this.isLoaded = false;

		if (saved) {
			const merged = {
				...DEFAULT_STATE,
				...saved,
				format, // Force the active format
				divisionCourtNames:
					saved.divisionCourtNames &&
					typeof saved.divisionCourtNames === 'object' &&
					!Array.isArray(saved.divisionCourtNames)
						? saved.divisionCourtNames
						: DEFAULT_STATE.divisionCourtNames
			};
			this.state = normalizeTournamentState(merged as any) as unknown as TournamentState;
		} else {
			const newState = JSON.parse(JSON.stringify(DEFAULT_STATE));
			newState.format = format;
			if (format === 'division') {
				newState.divisions = [
					{
						id: 'div-A',
						name: 'A',
						courts: 1,
						order: 0
					}
				];
			}
			this.state = normalizeTournamentState(newState as any) as unknown as TournamentState;
		}

		this.undoStack = [];
		this.isLoaded = true;
		this.save();
	}

	load() {
		let initialFormat = 'americano';
		if (typeof window !== 'undefined') {
			const path = window.location.pathname;
			if (path.includes('/winners-court')) {
				initialFormat = 'winners-court';
			} else if (path.includes('/division')) {
				initialFormat = 'division';
			} else if (path.includes('/bracket')) {
				initialFormat = 'bracket';
			}
		}

		const key = getTournamentStorageKey(initialFormat);
		const saved = StorageService.getItem(key) as any;
		if (saved) {
			const merged = {
				...DEFAULT_STATE,
				...saved,
				divisionCourtNames:
					saved.divisionCourtNames &&
					typeof saved.divisionCourtNames === 'object' &&
					!Array.isArray(saved.divisionCourtNames)
						? saved.divisionCourtNames
						: DEFAULT_STATE.divisionCourtNames
			};
			this.state = normalizeTournamentState(merged as any) as unknown as TournamentState;
		} else {
			const newState = JSON.parse(JSON.stringify(DEFAULT_STATE));
			newState.format = initialFormat as any;
			if (initialFormat === 'division') {
				newState.divisions = [
					{
						id: 'div-A',
						name: 'A',
						courts: 1,
						order: 0
					}
				];
			}
			this.state = normalizeTournamentState(newState as any) as unknown as TournamentState;
		}
		this.isLoaded = true;
	}

	save() {
		if (this.isLoaded) {
			const key = getTournamentStorageKey(this.state.format);
			StorageService.setItem(key, this.state);
			if (typeof window !== 'undefined') {
				(window as any).state = this.state;
			}
		}
	}

	// Derived state to check if undo is available
	canUndo = $derived(this.undoStack.length > 0);

	// Take a snapshot for undoing later
	snapshot() {
		const copy = JSON.parse(JSON.stringify(this.state));
		this.undoStack.push(copy);
		if (this.undoStack.length > 20) {
			this.undoStack.shift();
		}
	}

	undo() {
		if (this.undoStack.length === 0) return;
		const previousState = this.undoStack[this.undoStack.length - 1];
		this.undoStack = this.undoStack.slice(0, -1);
		this.state = previousState;
		this.save();
	}

	reset() {
		this.state = JSON.parse(JSON.stringify(DEFAULT_STATE));
		this.undoStack = [];
		this.save();
	}

	// --- State modification methods ---

	setState(payload: Partial<TournamentState>) {
		this.state = {
			...structuredClone(DEFAULT_STATE),
			...payload,
			tournamentId: payload.tournamentId || createId()
		};
		repairSavedDraw(this.state);
		this.undoStack = [];
		this.save();
	}

	updateField(key: keyof TournamentState, value: any) {
		const dataFields = ['schedule', 'players', 'leaderboard', 'format', 'allowCourtChange'];
		if (dataFields.includes(key as string)) {
			this.snapshot();
		}
		(this.state as any)[key] = value;
		this.save();
	}

	addPlayer(player: Player) {
		this.state.players.push(player);
		this.save();
	}

	get canAddLatePlayer() {
		const { format, completedAt, winnersCourt, schedule } = this.state;
		if (completedAt || format === 'division' || format === 'bracket') return false;
		if (format === 'winners-court') return Object.keys(winnersCourt?.sides ?? {}).length === 1;
		return !!schedule.length && !schedule.at(-1)?.completed;
	}

	addLatePlayer(player: Player): boolean {
		if (
			!this.canAddLatePlayer ||
			!player.name.trim() ||
			this.state.players.some(
				(p) =>
					p.id === player.id || p.name.trim().toLowerCase() === player.name.trim().toLowerCase()
			)
		)
			return false;
		this.snapshot();
		if (this.state.format === 'americano' || this.state.format === 'team') {
			this.state.format = this.state.format === 'team' ? 'teamMexicano' : 'mexicano';
			this.state.allRounds = null;
		}
		if (this.state.format === 'winners-court') {
			const pool = Object.keys(this.state.winnersCourt.sides)[0];
			queueLatePlayer(this.state.winnersCourt.sides[pool], { ...player, side: pool });
		} else {
			const effectiveCounts = this.state.leaderboard.map(
				(p) => (p.played ?? 0) + (p.rotationCredit ?? 0)
			);
			player = {
				...player,
				rotationCredit: effectiveCounts.length ? Math.min(...effectiveCounts) : 0
			};
		}
		this.state.players.push(player);
		this.state.leaderboard.push({
			...buildInitialLeaderboard([player], this.state.format)[0],
			previousRank: this.state.leaderboard.length + 1
		});
		this.save();
		return true;
	}

	removePlayer(playerId: string) {
		this.snapshot();
		this.state.players = this.state.players.filter((p) => p.id !== playerId);
		this.save();
	}

	clearPlayers() {
		this.state.players = [];
		this.save();
	}

	setBracket(bracket: any, config?: any) {
		this.state.bracket = bracket;
		if (config) {
			this.state.bracketConfig = config;
		}
		this.save();
	}

	updateBracketResult(matchId: number, score1: number | null, score2: number | null) {
		if (this.state.completedAt) return;
		if (!this.state.bracket) return;
		const updatedBracket = updateGeneratedBracketResult(
			this.state.bracket as any,
			matchId,
			score1,
			score2
		);
		this.state.bracket = updatedBracket as any;
		this.save();
	}

	clearBracket() {
		this.state.bracket = null;
		this.state.bracketConfig = undefined;
		this.save();
	}

	updateBracketScale(scale: number) {
		this.state.bracketScale = scale;
		this.save();
	}

	setHistory(history: any[]) {
		this.state.historyData = history;
		this.save();
	}

	updateTimer(payload: Partial<TournamentState['timer']>) {
		this.state.timer = { ...this.state.timer, ...payload };
		this.save();
	}

	updateNamingDraft(format: string, key: 'name' | 'notes', value: string) {
		if (!this.state.namingDrafts) {
			this.state.namingDrafts = {};
		}
		const currentDraft = this.state.namingDrafts[format] || { name: '', notes: '' };
		this.state.namingDrafts[format] = { ...currentDraft, [key]: value };
		this.save();
	}

	// --- Winners Court ---

	setWinnersCourt(winnersCourtState: WinnersCourtState | null) {
		this.state.winnersCourt = winnersCourtState;
		this.save();
	}

	setWinnersCourtSetup(winnersCourtSetup: WinnersCourtSetupDraft | null) {
		this.state.winnersCourtSetup = winnersCourtSetup;
		this.save();
	}

	clearWinnersCourtSetup() {
		this.state.winnersCourtSetup = null;
		this.save();
	}

	updateWinnersCourtResult(side: string, courtIndex: number, winner: 1 | 2) {
		if (this.state.completedAt) return;
		if (!this.state.winnersCourt) return;
		const updated = recordCourtResult(this.state.winnersCourt, side, courtIndex, winner);
		this.state.winnersCourt = updated;
		this.save();
	}

	advanceWinnersCourt(side: string) {
		if (this.state.completedAt) return;
		if (!this.state.winnersCourt) return;
		const result = advanceRound(this.state.winnersCourt, side);
		if (result && 'error' in result) {
			console.error('[WC] Advance round error:', result.error);
			return String(result.error);
		}
		this.state.winnersCourt = result;
		this.save();
	}

	clearWinnersCourtSide(side: string) {
		if (!this.state.winnersCourt) return;
		const cleared = clearSide(this.state.winnersCourt, side);
		this.state.winnersCourt = cleared;
		this.save();
	}

	// --- Match & Rounds ---

	swapMatchCourt(roundIndex: number, matchIndex: number, newCourt: number) {
		this.snapshot();
		const newSchedule = [...this.state.schedule];
		if (newSchedule[roundIndex] && newSchedule[roundIndex].matches[matchIndex]) {
			const newMatches = [...newSchedule[roundIndex].matches];
			newMatches[matchIndex] = { ...newMatches[matchIndex], court: newCourt };
			newSchedule[roundIndex] = { ...newSchedule[roundIndex], matches: newMatches };
			this.state.schedule = newSchedule;
			this.save();
		}
	}

	addRound(round: Round) {
		this.state.schedule.push({ ...round, number: this.state.schedule.length + 1 });
		this.state.isLocked = true;
		this.state.hideLeaderboard = false;
		this.save();
	}

	private scoreRound(currentRound: Round, completedAt: number) {
		const errors = validateRoundScores(currentRound, this.state);
		if (errors.length) return { ok: false as const, errors };

		const previous = withPreviousRanks(this.state.leaderboard, this.state);
		const leaderboard = currentRound.name
			? previous
			: calculateUpdatedLeaderboard(previous, currentRound.matches, currentRound.byes);
		const durationSeconds = this.state.roundStartedAt
			? Math.round((completedAt - this.state.roundStartedAt) / 1000)
			: 0;
		return {
			ok: true as const,
			leaderboard,
			round: { ...currentRound, completed: true, durationSeconds }
		};
	}

	finishTournament(saveHistory: (state: TournamentState) => void): string | null {
		if (this.state.completedAt) return 'This tournament has already finished.';
		const completedAt = Date.now();
		const { schedule, format } = this.state;
		const round = schedule.at(-1);
		const hasScore = round?.matches.some((m) => m.score1 != null || m.score2 != null);
		const result =
			round && !round.completed && hasScore ? this.scoreRound(round, completedAt) : null;
		if (result && !result.ok)
			return `Check the scores for round ${round!.number}. ${result.errors[0]}.`;
		if (
			!result &&
			format !== 'bracket' &&
			format !== 'winners-court' &&
			!schedule.some((r) => r.completed)
		)
			return 'Enter the scores for the first round before finishing the tournament.';

		const finished: TournamentState = {
			...this.state,
			schedule: result ? [...schedule.slice(0, -1), result.round] : schedule,
			leaderboard: result?.leaderboard ?? this.state.leaderboard,
			currentRound: result ? schedule.length : this.state.currentRound,
			hideLeaderboard: false,
			showPositionChanges: false,
			completedAt,
			roundStartedAt: null,
			timer: { ...this.state.timer, isRunning: false, status: 'paused' }
		};
		try {
			saveHistory(finished);
		} catch (error) {
			console.error('Could not save the finished tournament to history', error);
			return 'Could not save to history. Keep this tournament open, check browser storage and try again.';
		}
		this.snapshot();
		this.state = finished;
		this.save();
		return null;
	}

	completeRound(choices: (string | number)[] = []): {
		ok: boolean;
		errors?: string[];
		ties?: ReturnType<typeof qualificationTies>;
	} {
		const currentRoundIdx = this.state.schedule.length - 1;
		const currentRound = this.state.schedule[currentRoundIdx];
		if (this.state.completedAt || !currentRound || currentRound.completed)
			return { ok: false, errors: ['No active round'] };

		const completedAt = Date.now();
		const result = this.scoreRound(currentRound, completedAt);
		if (!result.ok) return result;
		const newLeaderboard = result.leaderboard;
		const isPlayoff = !!currentRound.name;
		const newSchedule = [...this.state.schedule];
		newSchedule[currentRoundIdx] = result.round;

		// 3. Generate next round
		let nextRoundBase: Round | null = null;
		const nextRoundIndex = newSchedule.length;
		let revisedRounds: Round[] | null = null;

		if (
			(this.state.format === 'americano' || this.state.format === 'team') &&
			this.state.allRounds &&
			nextRoundIndex < this.state.allRounds.length
		) {
			if (this.state.manualByes.length) {
				revisedRounds = scheduleAfterRest(
					this.state.allRounds,
					nextRoundIndex,
					this.state.players,
					this.state.courts,
					this.state.manualByes
				);
				if (!revisedRounds)
					return {
						ok: false,
						errors: [
							'Every remaining match needs a resting player. Change the rest selection to continue.'
						]
					};
			}
			nextRoundBase = { ...(revisedRounds ?? this.state.allRounds)[nextRoundIndex] };
		} else if (this.state.format === 'mexicano') {
			nextRoundBase = generateMexicanoNextRound({
				leaderboard: newLeaderboard,
				manualByes: this.state.manualByes,
				courts: this.state.courts,
				preferredPartners: this.state.preferredPartners,
				pairingStrategy: this.state.pairingStrategy,
				maxRepeats: this.state.maxRepeats,
				strictStrategy: this.state.strictStrategy,
				scheduleLength: newSchedule.length
			}) as any;
		} else if (this.state.format === 'teamMexicano') {
			nextRoundBase = generateTeamMexicanoNextRound({
				leaderboard: newLeaderboard,
				manualByes: this.state.manualByes,
				courts: this.state.courts,
				scheduleLength: newSchedule.length,
				pairingStrategy: this.state.pairingStrategy,
				maxRepeats: this.state.maxRepeats,
				strictStrategy: this.state.strictStrategy
			}) as any;
		} else if (this.state.format === 'division') {
			if (this.state.allRounds && nextRoundIndex < this.state.allRounds.length) {
				nextRoundBase = { ...this.state.allRounds[nextRoundIndex] };
			} else {
				const playoffState = {
					...this.state,
					schedule: newSchedule,
					leaderboard: newLeaderboard
				} as unknown as Parameters<typeof qualificationTies>[0];
				if (!isPlayoff) {
					const ties = qualificationTies(playoffState);
					if (ties.length && !validQualifierChoices(ties, choices))
						return { ok: false, ties, errors: ['Choose the teams advancing to the semifinals.'] };
				}
				nextRoundBase = generateNextDivisionPlayoffRound(
					playoffState,
					isPlayoff ? undefined : choices
				) as Round | null;
			}
		}

		if (nextRoundBase && !nextRoundBase.matches.length && this.state.manualByes.length) {
			return {
				ok: false,
				errors: ['Too few players or teams available. Change the rest selection to continue.']
			};
		}
		this.snapshot();
		if (revisedRounds) this.state.allRounds = revisedRounds;
		if (nextRoundBase && nextRoundBase.matches.length > 0) {
			newSchedule.push(nextRoundBase);
		} else {
			nextRoundBase = null;
		}

		this.state.schedule = newSchedule;
		this.state.leaderboard = newLeaderboard;
		this.state.currentRound = nextRoundIndex;
		this.state.manualByes = [];
		this.state.roundStartedAt = nextRoundBase ? completedAt : null;
		if (nextRoundBase && this.state.scoringMode === 'time') {
			const duration = this.state.pointsPerMatch;
			this.state.timer = {
				duration,
				remainingSeconds: duration * 60,
				isRunning: false,
				status: 'idle'
			};
		}
		this.state.ui.selectedMatchId = null;
		this.save();
		return { ok: true };
	}

	editRound(roundIndex: number, matchIndex?: number) {
		if (this.state.completedAt || roundIndex < 0 || roundIndex >= this.state.schedule.length)
			return;
		this.snapshot();

		const newSchedule = this.state.schedule.slice(0, roundIndex + 1);
		newSchedule[roundIndex] = {
			...newSchedule[roundIndex],
			completed: false,
			durationSeconds: undefined
		};

		const completedRounds = newSchedule.slice(0, roundIndex).filter((round) => round.completed);
		const recalculated = recalculateLeaderboard(this.state.players, completedRounds, this.state);

		this.state.schedule = newSchedule;
		this.state.currentRound = roundIndex;
		this.state.leaderboard = recalculated;
		this.state.manualByes = [];
		this.state.roundStartedAt = null;
		this.state.ui.selectedMatchId =
			matchIndex != null ? `round-${roundIndex}-match-${matchIndex}` : null;
		this.save();
	}
}

// Global instance to share state across components and routes
export const tournament = new TournamentStore();
