/**
 * Pure Winners Court generation functions
 * No state mutation - returns data only
 */

// ============ TYPES ============

export interface WCPlayer {
	id: string;
	name: string;
	side: string | null;
	rotationCredit?: number;
}

export interface WCCourt {
	id: number;
	team1: WCPlayer[];
	team2: WCPlayer[];
	score1: number;
	score2: number;
	winner: 1 | 2 | null;
}

export interface WCSideState {
	courts: WCCourt[];
	queue: WCPlayer[];
	round: number;
	history: WCRoundHistory[];
}

export interface WCRoundHistory {
	round: number;
	courts: WCCourt[];
}

export interface WinnersCourtState {
	sides: Record<string, WCSideState>;
	twist: boolean;
}

export interface WCConfig {
	poolCount: number;
	courtsPerPool: Record<string, number>; // Map of pool ID (A, B, C...) to court count
	twist: boolean;
}

// ============ HELPER FUNCTIONS ============

/**
 * Shuffle array using Fisher-Yates
 */
function shuffleArray<T>(arr: T[]): T[] {
	const result = [...arr];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

/**
 * Create courts from a list of players
 */
function createCourts(
	players: WCPlayer[],
	courtCount: number
): { courts: WCCourt[]; queue: WCPlayer[] } {
	const courts: WCCourt[] = [];
	let playerIdx = 0;

	for (let c = 0; c < courtCount; c++) {
		if (playerIdx + 4 > players.length) break;

		courts.push({
			id: c + 1,
			team1: [players[playerIdx++], players[playerIdx++]],
			team2: [players[playerIdx++], players[playerIdx++]],
			score1: 0,
			score2: 0,
			winner: null
		});
	}

	return {
		courts,
		queue: players.slice(playerIdx)
	};
}

// ============ MAIN GENERATION FUNCTIONS ============

/**
 * Generate Winners Court state from players
 */
export function generateWinnersCourt(players: WCPlayer[], config: WCConfig): WinnersCourtState {
	const { poolCount, courtsPerPool, twist } = config;
	const sides: Record<string, WCSideState> = {};
	const poolIds = ['A', 'B', 'C', 'D', 'E', 'F'];

	if (poolCount > 1) {
		// Multi-pool mode
		for (let i = 0; i < poolCount; i++) {
			const pid = poolIds[i];
			const poolPlayers = shuffleArray(players.filter((p) => p.side === pid));
			const count = courtsPerPool[pid] || 0;

			if (poolPlayers.length >= 4 && count >= 1) {
				const { courts, queue } = createCourts(poolPlayers, count);
				sides[pid] = { courts, queue, round: 1, history: [] };
			}
		}
	} else {
		// Single pool mode - ignore side property, everyone is A
		const shuffled = shuffleArray(players);
		const count = courtsPerPool['A'] || 0;
		const { courts, queue } = createCourts(shuffled, count);

		if (courts.length > 0) {
			sides['A'] = { courts, queue, round: 1, history: [] };
		}
	}

	return { sides, twist };
}

/**
 * Record a court result (winner = 1 or 2).
 * Returns new state.
 */
export function recordCourtResult(
	state: WinnersCourtState,
	side: string,
	courtIndex: number,
	winner: 1 | 2
): WinnersCourtState {
	if (!state.sides[side]) return state;

	const newSides = { ...state.sides };
	const sideState = { ...newSides[side] };
	const courts = [...sideState.courts];

	if (!courts[courtIndex]) return state;

	courts[courtIndex] = { ...courts[courtIndex], winner };
	sideState.courts = courts;
	newSides[side] = sideState;

	return { ...state, sides: newSides };
}

/**
 * Check if all courts in a side have results.
 */
export function allCourtsComplete(state: WinnersCourtState, side: string): boolean {
	if (!state.sides[side]) return false;
	return state.sides[side].courts.every((c) => c.winner !== null);
}

/** Count actual court appearances; the entry credit only affects the rest queue. */
function appearances(history: WCRoundHistory[]) {
	const played = new Map<string, number>();
	for (const round of history) {
		for (const court of round.courts) {
			for (const p of [...court.team1, ...court.team2])
				played.set(p.id, (played.get(p.id) ?? 0) + 1);
		}
	}
	return played;
}

export function queueLatePlayer(pool: WCSideState, player: WCPlayer) {
	const played = appearances(pool.history);
	const roster = [...pool.queue, ...pool.courts.flatMap((c) => [...c.team1, ...c.team2])];
	const rotationCredit = Math.min(
		...roster.map((p) => (played.get(p.id) ?? 0) + (p.rotationCredit ?? 0))
	);
	pool.queue.push({ ...player, rotationCredit });
}

/**
 * Advance to the next round (winners move up, losers move down).
 * Returns new state or error.
 */
export function advanceRound(
	state: WinnersCourtState,
	side: string
): WinnersCourtState | { error: string } {
	if (!state.sides[side]) return { error: 'Side not found' };

	const sideState = state.sides[side];

	// Check all courts complete
	if (!allCourtsComplete(state, side)) {
		return { error: 'Not all courts have results' };
	}

	// Collect winners and losers
	const winners: WCPlayer[] = [];
	const losers: WCPlayer[] = [];

	sideState.courts.forEach((court) => {
		if (court.winner === 1) {
			winners.push(...court.team1);
			losers.push(...court.team2);
		} else {
			winners.push(...court.team2);
			losers.push(...court.team1);
		}
	});

	// Create new history entry
	const newHistory: WCRoundHistory[] = [
		...sideState.history,
		{
			round: sideState.round,
			courts: JSON.parse(JSON.stringify(sideState.courts))
		}
	];

	// Rest rotates before court placement, so a winning streak cannot monopolize a court.
	const played = appearances(newHistory);
	const partners = new Map<string, Map<string, number>>();
	const lastPartner = new Map<string, string>();
	for (const round of state.twist ? newHistory : []) {
		for (const court of round.courts) {
			for (const [a, b] of [court.team1, court.team2]) {
				for (const [player, partner] of [
					[a, b],
					[b, a]
				]) {
					const counts = partners.get(player.id) ?? new Map<string, number>();
					counts.set(partner.id, (counts.get(partner.id) ?? 0) + 1);
					partners.set(player.id, counts);
					lastPartner.set(player.id, partner.id);
				}
			}
		}
	}
	const courtCount = sideState.courts.length;
	const rotation = [...sideState.queue, ...winners, ...losers].sort(
		(a, b) =>
			(played.get(a.id) ?? 0) +
			(a.rotationCredit ?? 0) -
			(played.get(b.id) ?? 0) -
			(b.rotationCredit ?? 0)
	);
	const active = new Set(rotation.slice(0, courtCount * 4).map((p) => p.id));
	const ranked = [...winners, ...sideState.queue, ...losers].filter((p) => active.has(p.id));
	const newQueue = rotation.slice(courtCount * 4);

	if (!state.twist) {
		// Keep both halves of a returning team together. A queue entrant can take a resting player's place.
		const continuing = new Map<string, string>();
		for (const court of sideState.courts) {
			for (const [a, b] of [court.team1, court.team2]) {
				continuing.set(a.id, b.id);
				continuing.set(b.id, a.id);
			}
		}
		const remaining = new Map(ranked.map((p) => [p.id, p]));
		const ordered: WCPlayer[] = [];
		for (const player of ranked) {
			if (!remaining.delete(player.id)) continue;
			const partner = remaining.get(continuing.get(player.id) ?? '');
			const other =
				partner ?? [...remaining.values()].find((p) => !remaining.has(continuing.get(p.id) ?? ''));
			if (!other) return { error: 'Incomplete Winners Court roster' };
			remaining.delete(other.id);
			ordered.push(player, other);
		}
		ranked.splice(0, ranked.length, ...ordered);
	}
	const { courts: newCourts } = createCourts(ranked, courtCount);
	if (state.twist) {
		for (const court of newCourts) {
			const [a, b, c, d] = [...court.team1, ...court.team2];
			const pairings = [
				[
					[a, b],
					[c, d]
				],
				[
					[a, c],
					[b, d]
				],
				[
					[a, d],
					[b, c]
				]
			];
			const count = (teams: WCPlayer[][], immediate: boolean) =>
				teams.reduce(
					(total, [p, q]) =>
						total +
						(immediate
							? Number(lastPartner.get(p.id) === q.id || lastPartner.get(q.id) === p.id)
							: (partners.get(p.id)?.get(q.id) ?? 0)),
					0
				);
			pairings.sort((x, y) => count(x, true) - count(y, true) || count(x, false) - count(y, false));
			[court.team1, court.team2] = pairings[0];
		}
	}

	const newSides = { ...state.sides };
	newSides[side] = {
		courts: newCourts,
		queue: newQueue,
		round: sideState.round + 1,
		history: newHistory
	};

	return { ...state, sides: newSides };
}

/**
 * Clear a specific side from Winners Court state.
 */
export function clearSide(state: WinnersCourtState, side: string): WinnersCourtState | null {
	if (!state.sides[side]) return state;

	const newSides = { ...state.sides };
	delete newSides[side];

	// If no sides left, return null to clear entirely
	if (Object.keys(newSides).length === 0) {
		return null;
	}

	return { ...state, sides: newSides };
}

/**
 * Clear Winners Court (return null)
 */
export function clearWinnersCourt(): null {
	return null;
}
