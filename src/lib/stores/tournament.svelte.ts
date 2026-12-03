import { getTournamentStorageKey } from '$lib/tournament/navigation';
import { createId } from '$lib/shared/utils';
import { StorageService } from '$lib/shared/storage';
import { generateMexicanoNextRound, generateTeamMexicanoNextRound } from '$lib/tournament/scoring';
import { playerWithoutPartner } from '$lib/tournament/scoring/mexicanoGenerator';
import {
	calculateUpdatedLeaderboard,
	rankedStandings,
	usesIndividualStandings,
	type LeaderboardPlayer
} from '$lib/tournament/scoring/playerStats';
import { scheduleAfterRest } from '$lib/tournament/scoring/manualRest';
import { validateMatchScore, validateRoundScores } from '$lib/tournament/scoring/scoreValidation';
import {
	generateNextDivisionPlayoffRound,
	generateSemifinalRounds,
	hasValidPlayoffSources,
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
import { normalizeTournamentState } from '$lib/tournament/core/normalization';
import { syncDivisionCourtNames } from '$lib/tournament/courtNames';

// --- Types ---
export interface Player {
	skill?: number;
	id: string;
	name: string;
	lockedCourt?: number | null;
	rotationCredit?: number;
	joinedAtRound?: number;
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
	rankingCriteria: 'points' | 'avgPoints' | 'wins' | 'winRatio' | 'pointRatio';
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
	allowPlayerReports?: boolean;
	tournamentName: string;
	tournamentNotes: string;
	schedule: Round[];
	currentRound: number;
	roundStartedAt: number | null;
	sessionStartedAt: number | null;
	leaderboard: any[];
	allRounds: Round[] | null;
	originalAllRounds?: Round[] | null;
	historyData: any[];
	timer: {
		remainingSeconds: number;
		isRunning: boolean;
		duration: number;
		status: 'idle' | 'running' | 'paused' | 'completed';
		endsAt?: number | null;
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

export function createDefaultState(): TournamentState {
	return {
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
		allowPlayerReports: true,
		tournamentName: '',
		tournamentNotes: '',
		schedule: [],
		currentRound: 0,
		roundStartedAt: null,
		sessionStartedAt: null,
		leaderboard: [],
		allRounds: null,
		originalAllRounds: null,
		historyData: [],
		timer: {
			remainingSeconds: 720,
			isRunning: false,
			duration: 12,
			status: 'idle',
			endsAt: null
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
			'winners-court': { name: '', notes: '' }
		}
	};
}

function isPlainObject(value: unknown): value is Record<string, any> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeTournamentState(
	incoming: Partial<TournamentState> | null | undefined,
	formatOverride?: TournamentState['format']
): TournamentState {
	const base = createDefaultState();
	const raw = isPlainObject(incoming) ? incoming : {};
	const rawDrafts = isPlainObject(raw.namingDrafts) ? raw.namingDrafts : {};
	const mergedDrafts: Record<string, { name: string; notes: string }> = {
		...base.namingDrafts
	};
	for (const [key, draft] of Object.entries(rawDrafts)) {
		const targetKey = key === 'winnersCourt' ? 'winners-court' : key;
		if (isPlainObject(draft)) {
			mergedDrafts[targetKey] = {
				name: typeof draft.name === 'string' ? draft.name : '',
				notes: typeof draft.notes === 'string' ? draft.notes : ''
			};
		}
	}

	const merged: TournamentState = {
		...base,
		...raw,
		format: formatOverride ?? (raw.format as TournamentState['format']) ?? base.format,
		allowPlayerReports: raw.allowPlayerReports !== undefined ? Boolean(raw.allowPlayerReports) : true,
		timer: {
			...base.timer,
			...(isPlainObject(raw.timer) ? raw.timer : {}),
			endsAt: isPlainObject(raw.timer) && raw.timer.endsAt !== undefined ? raw.timer.endsAt : null
		},
		ui: {
			...base.ui,
			...(isPlainObject(raw.ui) ? raw.ui : {})
		},
		divisionCourtNames: isPlainObject(raw.divisionCourtNames)
			? { ...base.divisionCourtNames, ...raw.divisionCourtNames }
			: { ...base.divisionCourtNames },
		namingDrafts: mergedDrafts
	};

	try {
		return normalizeTournamentState(merged as any) as unknown as TournamentState;
	} catch (error) {
		console.warn('[TournamentStore] Failed to normalize tournament state:', error);
		return merged;
	}
}

function buildInitialLeaderboard(players: Player[], format: string): LeaderboardPlayer[] {
	return players.map((player, index) => ({
		id: player.id,
		name: player.name,
		division: player.division,
		divisionId: player.divisionId,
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
	state = $state<TournamentState>(createDefaultState());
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
		const saved = StorageService.getItem(key) as Partial<TournamentState> | null;

		this.isLoaded = false;

		if (saved) {
			this.state = mergeTournamentState(saved, format);
		} else {
			const newState = createDefaultState();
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
			this.state = mergeTournamentState(newState, format);
		}

		this.undoStack = [];
		this.isLoaded = true;
		this.save();
	}

	load() {
		let initialFormat: TournamentState['format'] = 'americano';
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
		const saved = StorageService.getItem(key) as Partial<TournamentState> | null;
		if (saved) {
			this.state = mergeTournamentState(saved);
		} else {
			const newState = createDefaultState();
			newState.format = initialFormat;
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
			this.state = mergeTournamentState(newState, initialFormat);
		}
		this.isLoaded = true;
	}

	save() {
		if (this.isLoaded) {
			const key = getTournamentStorageKey(this.state.format);
			StorageService.setItem(key, this.state);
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
		const currentFormat = this.state.format;
		const fresh = createDefaultState();
		fresh.format = currentFormat;
		if (currentFormat === 'division') {
			fresh.divisions = [{ id: 'div-A', name: 'A', courts: 1, order: 0 }];
		}
		this.state = mergeTournamentState(fresh, currentFormat);
		this.undoStack = [];
		this.save();
	}

	resetTournament() {
		this.snapshot();
		const duration =
			this.state.scoringMode === 'time'
				? this.state.pointsPerMatch
				: (this.state.timer?.duration ?? 12);
		this.state = {
			...this.state,
			isLocked: false,
			completedAt: null,
			tournamentId: undefined,
			currentRound: 0,
			roundStartedAt: null,
			sessionStartedAt: null,
			schedule: [],
			leaderboard: [],
			allRounds: null,
			originalAllRounds: null,
			manualByes: [],
			winnersCourt: null,
			bracket: null,
			hideLeaderboard: true,
			ui: {
				...this.state.ui,
				selectedMatchId: null
			},
			timer: {
				duration,
				remainingSeconds: duration * 60,
				isRunning: false,
				status: 'idle',
				endsAt: null
			}
		};
		this.save();
	}

	startTournament(payload: Partial<TournamentState>) {
		this.snapshot();
		const merged = mergeTournamentState({
			...this.state,
			...payload,
			format: payload.format ?? this.state.format,
			tournamentId: payload.tournamentId || createId(),
			isLocked: true,
			completedAt: null,
			currentRound: 1,
			hideLeaderboard: payload.hideLeaderboard ?? this.state.hideLeaderboard,
			roundStartedAt: payload.roundStartedAt ?? Date.now(),
			sessionStartedAt: payload.sessionStartedAt ?? Date.now(),
			originalAllRounds: payload.originalAllRounds ?? null,
			ui: {
				...this.state.ui,
				...(isPlainObject(payload.ui) ? payload.ui : {}),
				selectedMatchId: null
			}
		});
		if (merged.scoringMode === 'time' && !payload.timer) {
			merged.timer = {
				duration: merged.pointsPerMatch,
				remainingSeconds: merged.pointsPerMatch * 60,
				isRunning: false,
				status: 'idle',
				endsAt: null
			};
		}
		this.state = merged;
		this.save();
	}

	// --- State modification methods ---

	setState(payload: Partial<TournamentState>) {
		this.state = mergeTournamentState({
			...payload,
			tournamentId: payload.tournamentId || createId()
		});
		this.undoStack = [];
		this.save();
	}

	updateField(key: keyof TournamentState, value: any) {
		const dataFields = ['schedule', 'players', 'leaderboard', 'format', 'allowCourtChange', 'divisions'];
		if (dataFields.includes(key as string)) {
			this.snapshot();
		}
		(this.state as any)[key] = value;
		if (key === 'format' && value !== 'mexicano') {
			this.state.preferredPartners = [];
		}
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
		if (
			(this.state.format === 'mexicano' || this.state.format === 'americano') &&
			this.state.preferredPartners.length &&
			playerWithoutPartner([...this.state.players, player], this.state.preferredPartners)
		) {
			return false;
		}
		this.snapshot();
		if (this.state.format === 'americano' || this.state.format === 'team') {
			const nextFormat = this.state.format === 'team' ? 'teamMexicano' : 'mexicano';
			this.state.format = nextFormat;
			this.state.allRounds = null;
			this.state.originalAllRounds = null;
			if (nextFormat === 'teamMexicano') {
				this.state.preferredPartners = [];
			}
		}
		if (this.state.format === 'winners-court') {
			const pool = Object.keys(this.state.winnersCourt.sides)[0];
			const maxPoolRound = Math.max(
				0,
				...Object.values(this.state.winnersCourt.sides).map((s: any) => Number(s?.round) || 0)
			);
			player = { ...player, joinedAtRound: maxPoolRound + 1 };
			queueLatePlayer(this.state.winnersCourt.sides[pool], { ...player, side: pool });
		} else {
			const effectiveCounts = this.state.leaderboard.map(
				(p) => (p.played ?? 0) + (p.rotationCredit ?? 0)
			);
			player = {
				...player,
				joinedAtRound: this.state.schedule.length + 1,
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
		const target = String(playerId);
		this.state.players = this.state.players.filter((p) => String(p.id) !== target);
		this.state.preferredPartners = this.state.preferredPartners.filter(
			(pair) => String(pair.player1Id) !== target && String(pair.player2Id) !== target
		);
		this.state.manualByes = this.state.manualByes.filter((id) => String(id) !== target);
		this.save();
	}

	clearPlayers() {
		this.snapshot();
		this.state.players = [];
		this.state.preferredPartners = [];
		this.state.manualByes = [];
		this.save();
	}

	addDivision() {
		const divs = [...(this.state.divisions || [])];
		const existingNames = new Set(divs.map((d) => d.name.trim().toLowerCase()));
		let name = '';
		for (let i = 0; i < 26; i++) {
			const candidate = String.fromCharCode(65 + i);
			if (!existingNames.has(candidate.toLowerCase())) {
				name = candidate;
				break;
			}
		}
		if (!name) name = `Div ${divs.length + 1}`;
		divs.push({
			id: createId(),
			name,
			courts: 1,
			order: divs.length
		});
		this.state.divisions = divs;
		this.state.divisionCourtNames = syncDivisionCourtNames(divs, this.state.divisionCourtNames);
		this.save();
	}

	removeDivision(id: string): boolean {
		const divs = this.state.divisions || [];
		if (divs.length <= 1) return false;
		const remaining = divs
			.filter((d) => d.id !== id)
			.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
			.map((d, index) => ({ ...d, order: index }));
		if (remaining.length === divs.length || remaining.length === 0) return false;

		this.snapshot();
		const fallback = remaining[0];
		this.state.divisions = remaining;
		this.state.players = this.state.players.map((player) =>
			player.divisionId === id
				? { ...player, divisionId: fallback.id, division: fallback.name }
				: player
		);
		this.state.divisionCourtNames = syncDivisionCourtNames(
			remaining,
			this.state.divisionCourtNames
		);
		this.save();
		return true;
	}

	updateDivision(id: string, field: 'name' | 'courts', value: string | number) {
		const divs = this.state.divisions || [];
		if (!divs.some((d) => d.id === id)) return;
		if (field === 'name') {
			const nextName = String(value);
			this.state.divisions = divs.map((d) => (d.id === id ? { ...d, name: nextName } : d));
			this.state.players = this.state.players.map((player) =>
				player.divisionId === id ? { ...player, division: nextName } : player
			);
		} else {
			const nextCourts = Math.max(1, Math.min(50, Math.floor(Number(value) || 1)));
			const updated = divs.map((d) => (d.id === id ? { ...d, courts: nextCourts } : d));
			this.state.divisions = updated;
			this.state.divisionCourtNames = syncDivisionCourtNames(
				updated,
				this.state.divisionCourtNames
			);
		}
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
		if ((updatedBracket as unknown) === this.state.bracket) return;
		this.snapshot();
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

	updateWinnersCourtResult(side: string, courtIndex: number, winner: 1 | 2 | null) {
		if (this.state.completedAt) return;
		if (!this.state.winnersCourt) return;
		const sideState = this.state.winnersCourt.sides?.[side];
		const court = sideState?.courts?.[courtIndex];
		if (!court) return;
		this.snapshot();
		if (winner === null) {
			const newSides = { ...this.state.winnersCourt.sides };
			const newCourts = [...sideState.courts];
			newCourts[courtIndex] = { ...court, winner: null };
			newSides[side] = { ...sideState, courts: newCourts };
			this.state.winnersCourt = { ...this.state.winnersCourt, sides: newSides };
		} else {
			this.state.winnersCourt = recordCourtResult(
				this.state.winnersCourt,
				side,
				courtIndex,
				winner
			);
		}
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
		this.snapshot();
		this.state.winnersCourt = result;
		const maxPoolRound = Math.max(
			1,
			...Object.values(result.sides || {}).map((s: any) => Number(s?.round) || 1)
		);
		this.state.currentRound = maxPoolRound;
		this.save();
	}

	clearWinnersCourtSide(side: string) {
		if (!this.state.winnersCourt) return;
		this.snapshot();
		const cleared = clearSide(this.state.winnersCourt, side);
		this.state.winnersCourt = cleared;
		this.save();
	}

	// --- Match & Rounds ---

	swapMatchCourt(roundIndex: number, matchIndex: number, newCourt: number) {
		const round = this.state.schedule[roundIndex];
		const targetMatch = round?.matches?.[matchIndex];
		if (!round || !targetMatch || !Number.isInteger(newCourt) || newCourt < 1) return;
		const oldCourt = targetMatch.court;
		if (oldCourt === newCourt) return;

		this.snapshot();
		const newSchedule = [...this.state.schedule];
		const newMatches = round.matches.map((match) => ({ ...match }));
		const occupantIdx = newMatches.findIndex(
			(match, idx) => idx !== matchIndex && match.court === newCourt
		);
		if (occupantIdx !== -1) {
			newMatches[occupantIdx].court = oldCourt;
		}
		newMatches[matchIndex].court = newCourt;
		newSchedule[roundIndex] = { ...round, matches: newMatches };
		this.state.schedule = newSchedule;
		this.save();
	}

	updateMatchScore(roundIndex: number, matchIndex: number, nextMatch: Match) {
		if (this.state.completedAt) return;
		const round = this.state.schedule[roundIndex];
		if (!round || !round.matches?.[matchIndex]) return;
		this.snapshot();
		const newMatches = round.matches.map((m, idx) => (idx === matchIndex ? nextMatch : m));
		const newSchedule = this.state.schedule.map((r, idx) =>
			idx === roundIndex ? { ...r, matches: newMatches } : r
		);
		this.state.schedule = newSchedule;
		this.save();
	}

	editMatchScoreInPlace(roundIndex: number, matchIndex: number, nextMatch: Match) {
		if (this.state.completedAt) return;
		const round = this.state.schedule[roundIndex];
		if (!round || !round.matches?.[matchIndex]) return;
		if (
			validateMatchScore(nextMatch, {
				...this.state,
				requireWinner: round.name === 'Semifinal' || round.name === 'Final'
			})
		)
			return;

		this.snapshot();
		const updatedMatches = round.matches.map((m, idx) => (idx === matchIndex ? nextMatch : m));
		const updatedRound: Round = { ...round, matches: updatedMatches };
		let newSchedule = this.state.schedule.map((r, idx) =>
			idx === roundIndex ? updatedRound : r
		);

		const completedRounds = newSchedule.filter((r) => r.completed);
		let recalculated = recalculateLeaderboard(this.state.players, completedRounds, this.state);

		const isRoundValid = validateRoundScores(updatedRound, this.state).length === 0;
		if (this.state.format === 'division' && isRoundValid) {
			const hasPlayoffs = newSchedule.some((r) => r.name === 'Semifinal' || r.name === 'Final');
			if (!updatedRound.name && hasPlayoffs) {
				const oldCompletedLeague = this.state.schedule.filter((r) => r.completed && !r.name);
				const oldLeaderboard = recalculateLeaderboard(
					this.state.players,
					oldCompletedLeague,
					this.state
				);
				const savedSemi = newSchedule.find((r) => r.name === 'Semifinal');
				const oldPlayoffState = {
					...this.state,
					schedule: this.state.schedule.filter((r) => !r.name),
					leaderboard: oldLeaderboard
				} as unknown as Parameters<typeof generateSemifinalRounds>[0];
				const newPlayoffState = {
					...this.state,
					schedule: newSchedule.filter((r) => !r.name),
					leaderboard: recalculated
				} as unknown as Parameters<typeof generateSemifinalRounds>[0];

				const newTies = qualificationTies(newPlayoffState);
				const choices = savedSemi?.qualifierChoices;
				const tiesInvalidated =
					newTies.length > 0 && !validQualifierChoices(newTies, choices ?? []);

				const oldSemis = generateSemifinalRounds(oldPlayoffState, choices);
				const newSemis = generateSemifinalRounds(newPlayoffState, choices);
				const serializeSemis = (
					rounds: Array<{
						matches: Array<{
							team1: Array<{ id: string | number }>;
							team2: Array<{ id: string | number }>;
						}>;
					}>
				) =>
					rounds
						.flatMap((r) => r.matches)
						.map((m) => `${m.team1.map((p) => p.id).join(',')}v${m.team2.map((p) => p.id).join(',')}`)
						.join('|');

				if (tiesInvalidated || serializeSemis(oldSemis) !== serializeSemis(newSemis)) {
					newSchedule = newSchedule.filter((r) => !r.name);
					this.state.currentRound = newSchedule.length;
					this.state.ui.selectedMatchId = null;
				}
			} else if (updatedRound.name === 'Semifinal') {
				const finalRound = newSchedule.find((r) => r.name === 'Final');
				const semis = newSchedule
					.filter((r) => r.name === 'Semifinal')
					.flatMap((r) => r.matches);
				if (finalRound && finalRound.matches.some((m) => !hasValidPlayoffSources(m, semis))) {
					newSchedule = newSchedule.filter((r) => r.name !== 'Final');
					this.state.currentRound = newSchedule.length;
					this.state.ui.selectedMatchId = null;
				}
			}
		}

		if (newSchedule.length < this.state.schedule.length) {
			const lastIndex = newSchedule.length - 1;
			newSchedule[lastIndex] = { ...newSchedule[lastIndex], completed: false };
			recalculated = recalculateLeaderboard(
				this.state.players,
				newSchedule.filter((round) => round.completed),
				this.state
			);
			this.state.roundStartedAt = null;
		}

		this.state.schedule = newSchedule;
		this.state.leaderboard = recalculated;
		this.save();
	}

	addRound(round: Round) {
		this.state.schedule.push({ ...round, number: this.state.schedule.length + 1 });
		this.state.currentRound = this.state.schedule.length;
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
		const durationSeconds =
			currentRound.durationSeconds ??
			(this.state.roundStartedAt ? Math.round((completedAt - this.state.roundStartedAt) / 1000) : 0);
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
		for (const completedRound of schedule) {
			if (!completedRound.completed) continue;
			const [error] = validateRoundScores(completedRound, this.state);
			if (error) return `Check the scores for round ${completedRound.number}. ${error}.`;
		}
		const round = schedule.at(-1);
		const hasScore = round?.matches.some((m) => m.score1 != null || m.score2 != null);
		const result =
			round && !round.completed && hasScore ? this.scoreRound(round, completedAt) : null;
		if (result && !result.ok)
			return `Check the scores for round ${round!.number}. ${result.errors[0]}.`;

		const nextSchedule = result
			? [...schedule.slice(0, -1), result.round]
			: round && !round.completed && !hasScore
				? schedule.slice(0, -1)
				: schedule;

		if (
			!result &&
			format !== 'bracket' &&
			format !== 'winners-court' &&
			!nextSchedule.some((r) => r.completed)
		)
			return 'Enter the scores for the first round before finishing the tournament.';

		const finished: TournamentState = {
			...this.state,
			schedule: nextSchedule,
			leaderboard: result?.leaderboard ?? this.state.leaderboard,
			currentRound:
				format === 'bracket' || format === 'winners-court'
					? Math.max(1, this.state.currentRound)
					: nextSchedule.length,
			hideLeaderboard: false,
			showPositionChanges: false,
			completedAt,
			roundStartedAt: null,
			timer: { ...this.state.timer, isRunning: false, status: 'paused', endsAt: null }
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
				scheduleLength: newSchedule.length,
				rankingCriteria: this.state.rankingCriteria,
				tiebreaker: this.state.tiebreaker
			} as any) as any;
		} else if (this.state.format === 'teamMexicano') {
			nextRoundBase = generateTeamMexicanoNextRound({
				leaderboard: newLeaderboard,
				manualByes: this.state.manualByes,
				courts: this.state.courts,
				scheduleLength: newSchedule.length,
				pairingStrategy: this.state.pairingStrategy,
				maxRepeats: this.state.maxRepeats,
				strictStrategy: this.state.strictStrategy,
				rankingCriteria: this.state.rankingCriteria,
				tiebreaker: this.state.tiebreaker
			} as any) as any;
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
		if (revisedRounds) {
			if (!this.state.originalAllRounds && this.state.allRounds) {
				this.state.originalAllRounds = JSON.parse(JSON.stringify(this.state.allRounds));
			}
			this.state.allRounds = revisedRounds;
		}
		if (nextRoundBase && nextRoundBase.matches.length > 0) {
			newSchedule.push(nextRoundBase);
		} else {
			nextRoundBase = null;
		}

		this.state.schedule = newSchedule;
		this.state.leaderboard = newLeaderboard;
		this.state.currentRound = newSchedule.length;
		this.state.manualByes = [];
		this.state.roundStartedAt = nextRoundBase ? completedAt : null;
		if (nextRoundBase && this.state.scoringMode === 'time') {
			const duration = this.state.pointsPerMatch;
			this.state.timer = {
				duration,
				remainingSeconds: duration * 60,
				isRunning: false,
				status: 'idle',
				endsAt: null
			};
		}
		this.state.ui.selectedMatchId = null;
		this.save();
		return { ok: true };
	}

	editRound(
		roundIndex: number,
		matchIndex?: number,
		options?: { keepLaterRounds?: boolean }
	) {
		if (this.state.completedAt || roundIndex < 0 || roundIndex >= this.state.schedule.length)
			return;
		this.snapshot();

		if (options?.keepLaterRounds) {
			this.state.ui.selectedMatchId =
				matchIndex != null ? `round-${roundIndex}-match-${matchIndex}` : null;
			this.save();
			return;
		}

		const newSchedule = this.state.schedule.slice(0, roundIndex + 1);
		newSchedule[roundIndex] = {
			...newSchedule[roundIndex],
			completed: false,
			durationSeconds: undefined
		};

		if (this.state.originalAllRounds) {
			this.state.allRounds = JSON.parse(JSON.stringify(this.state.originalAllRounds));
		}

		const targetRound = roundIndex + 1;
		const removedLateIds = new Set(
			this.state.players
				.filter((p) => p.joinedAtRound != null && p.joinedAtRound > targetRound)
				.map((p) => String(p.id))
		);
		if (removedLateIds.size > 0) {
			this.state.players = this.state.players.filter((p) => !removedLateIds.has(String(p.id)));
			this.state.preferredPartners = this.state.preferredPartners.filter(
				(pair) =>
					!removedLateIds.has(String(pair.player1Id)) &&
					!removedLateIds.has(String(pair.player2Id))
			);
		}

		const completedRounds = newSchedule.slice(0, roundIndex).filter((round) => round.completed);
		const recalculated = recalculateLeaderboard(this.state.players, completedRounds, this.state);

		this.state.schedule = newSchedule;
		this.state.currentRound = roundIndex + 1;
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
