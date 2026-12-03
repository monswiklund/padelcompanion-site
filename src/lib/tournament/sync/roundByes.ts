type Entrant = { id: string | number };
type Round = {
	matches: { team1: Entrant[]; team2: Entrant[] }[];
	byes?: Entrant[];
};
interface State {
	format?: string;
	players: Entrant[];
	schedule?: Round[];
	allRounds?: Round[] | null;
	originalAllRounds?: Round[] | null;
	derivedRoundByes?: unknown;
}

const ROUND_KEYS = ['schedule', 'allRounds', 'originalAllRounds'] as const;
// Legacy readers need full lists. Bound that expansion independently of the compact request limits.
const MAX_EXPANDED_SNAPSHOT_BYTES = 256 * 1_048_576;
const encoder = new TextEncoder();
const jsonBytes = (value: unknown) => encoder.encode(JSON.stringify(value)).length;

/** Omit only rest lists that can be reconstructed without changing order or player metadata. */
export function compactRoundByes<T extends State>(state: T): T {
	if (!['americano', 'team'].includes(state.format ?? '') || state.derivedRoundByes !== undefined)
		return state;
	const playerJson = new Map(state.players.map((player) => [player, JSON.stringify(player)]));
	const derived = {
		version: 1,
		schedule: [] as number[],
		allRounds: [] as number[],
		originalAllRounds: [] as number[]
	};
	const result: State = { ...state };
	for (const key of ROUND_KEYS) {
		const rounds = state[key];
		if (!Array.isArray(rounds)) continue;
		result[key] = rounds.map((round, index) => {
			if (!round.byes?.length) return round;
			const active = new Set(
				round.matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id))
			);
			const expected = state.players.filter((player) => !active.has(player.id));
			if (
				round.byes.length !== expected.length ||
				!round.byes.every(
					(player, i) =>
						player === expected[i] || JSON.stringify(player) === playerJson.get(expected[i])
				)
			)
				return round;
			derived[key].push(index);
			const compact = { ...round };
			delete compact.byes;
			return compact;
		});
	}
	if (ROUND_KEYS.every((key) => derived[key].length === 0)) return state;
	result.derivedRoundByes = derived;
	return result as T;
}

/** Validate the full implied size before allocating any derived lists. */
export function expandRoundByes<T extends State>(state: T, materialize = true): T {
	const data = state.derivedRoundByes;
	if (data === undefined) return state;
	const invalid = () => {
		throw Object.assign(new Error('Invalid compact tournament snapshot'), { status: 400 });
	};
	if (
		!data ||
		typeof data !== 'object' ||
		Array.isArray(data) ||
		(data as { version?: unknown }).version !== 1 ||
		!['americano', 'team'].includes(state.format ?? '')
	)
		return invalid();
	const derived = data as { version: 1 } & Record<(typeof ROUND_KEYS)[number], unknown>;
	const playerBytes = state.players.map(jsonBytes);
	let expandedBytes = jsonBytes(state);
	const plans = new Map<Round, Set<string | number>>();
	for (const key of ROUND_KEYS) {
		const indices = derived[key];
		if (!Array.isArray(indices)) return invalid();
		const rounds = state[key];
		const seen = new Set<number>();
		for (const index of indices) {
			if (
				!Number.isSafeInteger(index) ||
				index < 0 ||
				!Array.isArray(rounds) ||
				index >= rounds.length ||
				seen.has(index)
			)
				return invalid();
			seen.add(index);
			const round = rounds[index];
			if (!round || !Array.isArray(round.matches) || round.byes !== undefined) return invalid();
			const active = new Set<string | number>();
			for (const match of round.matches) {
				if (!match || !Array.isArray(match.team1) || !Array.isArray(match.team2)) return invalid();
				for (const player of [...match.team1, ...match.team2]) {
					if (!player || !['string', 'number'].includes(typeof player.id)) return invalid();
					active.add(player.id);
				}
			}
			let byeBytes = 0;
			state.players.forEach((player, i) => {
				if (!active.has(player.id)) byeBytes += playerBytes[i] + 1;
			});
			// Include the byes property, separator, brackets and commas. Retained metadata makes this an upper bound.
			expandedBytes += 8 + Math.max(2, byeBytes + 1);
			if (expandedBytes > MAX_EXPANDED_SNAPSHOT_BYTES) {
				throw Object.assign(new Error('Tournament snapshot expands beyond the supported size'), {
					status: 413
				});
			}
			if (materialize) plans.set(round, active);
		}
	}
	if (!materialize) return state;
	// Separate rest records from roster normalization.
	const restPlayers = structuredClone(state.players);
	const result: State = { ...state };
	for (const key of ROUND_KEYS) {
		const rounds = state[key];
		if (!Array.isArray(rounds)) continue;
		result[key] = rounds.map((round) => {
			const active = plans.get(round);
			return active
				? { ...round, byes: restPlayers.filter((player) => !active.has(player.id)) }
				: round;
		});
	}
	delete result.derivedRoundByes;
	return result as T;
}
