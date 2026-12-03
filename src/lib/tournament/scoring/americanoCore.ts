/**
 * Pure Americano generation functions
 * No state mutation - returns data only
 */

export interface Player {
	id: string | number;
	name: string;
	isBye?: boolean;
	skill?: number;
}

export interface Match {
	court: number;
	team1: Player[];
	team2: Player[];
}

export interface Round {
	number: number;
	matches: Match[];
	byes: Player[];
}

export interface AmericanoConfig {
	balanceByLevel?: boolean;
	bookedRounds?: number;
	players: Player[];
	courts: number;
}

type Partnership = [number, number];
export type IndexedMatch = [number[], number[]];
export type IndexedRound = IndexedMatch[];

/** Every real pair occurs once; -1 is an internal bye, never a player ID. */
function roundRobinPairs(count: number): Partnership[][] {
	const rotating = Array.from({ length: count % 2 ? count : count - 1 }, (_, i) => i + 1);
	if (count % 2) rotating[rotating.length - 1] = -1;
	const rounds: Partnership[][] = [];
	for (let round = 0; round < rotating.length; round++) {
		const circle = [0, ...rotating];
		const pairs: Partnership[] = [];
		for (let i = 0; i < circle.length / 2; i++) {
			const a = circle[i];
			const b = circle[circle.length - 1 - i];
			if (a >= 0 && b >= 0) pairs.push([a, b]);
		}
		rounds.push(pairs);
		rotating.unshift(rotating.pop()!);
	}
	return rounds;
}

/** Fit an unordered pool of games without extending the schedule unnecessarily. */
export function packMatches(
	matches: IndexedMatch[],
	courts: number,
	roundLimit = Math.ceil(matches.length / courts)
): IndexedRound[] {
	let best: IndexedRound[] = [];
	const attempts = Math.min(matches.length > 128 ? 4 : 32, matches.length);
	for (let attempt = 0; attempt < attempts; attempt++) {
		const start = Math.floor((attempt * matches.length) / attempts);
		const remaining = [...matches.slice(start), ...matches.slice(0, start)];
		const packed: IndexedRound[] = [];
		while (remaining.length) {
			const active = new Set<number>();
			const round: IndexedRound = [];
			for (let i = 0; i < remaining.length && round.length < courts; ) {
				const match = remaining[i];
				if (match.flat().some((player) => active.has(player))) {
					i++;
					continue;
				}
				remaining.splice(i, 1);
				round.push(match);
				match.flat().forEach((player) => active.add(player));
			}
			packed.push(round);
		}
		if (!best.length || packed.length < best.length) best = packed;
		if (best.length <= roundLimit) break;
	}
	return best;
}

/** Prioritize players waiting longest while keeping completed game counts close. */
export function orderRounds(rounds: IndexedRound[], count: number): IndexedRound[] {
	const remaining = rounds.map((round) => ({ round, active: round.flat(2) }));
	const ordered: typeof remaining = [];
	const played = Array<number>(count).fill(0);
	const lastPlayed = Array<number>(count).fill(-1);
	while (remaining.length) {
		const mostPlayed = Math.max(...played);
		let best = 0;
		let bestScore = -Infinity;
		// Bound optional ordering work for large rosters without dropping any games.
		const candidates = count <= 32 ? remaining.length : Math.min(remaining.length, 256);
		for (let index = 0; index < candidates; index++) {
			const { active } = remaining[index];
			let score = 0;
			for (const player of active) {
				score += 4 * (mostPlayed - played[player]) + (ordered.length - lastPlayed[player]) ** 2;
			}
			score /= active.length;
			if (score > bestScore) {
				best = index;
				bestScore = score;
			}
		}
		const [entry] = remaining.splice(best, 1);
		for (const player of entry.active) {
			played[player]++;
			lastPlayed[player] = ordered.length;
		}
		ordered.push(entry);
	}

	// Smooth long idle runs, including the beginning/end, with local round swaps.
	// This changes only ordering. Keep the optional search bounded on large events.
	if (count <= 32) {
		const appearances = Array.from({ length: count }, () => [] as number[]);
		ordered.forEach(({ active }, round) =>
			active.forEach((player) => appearances[player].push(round))
		);
		const gapCost = (before: number, after: number) => (after - before - 1) ** 3;
		function moveCost(player: number, from: number, to: number): number {
			const positions = appearances[player];
			const index = positions.indexOf(from);
			const before = positions[index - 1] ?? -1;
			const after = positions[index + 1] ?? ordered.length;
			let delta = gapCost(before, after) - gapCost(before, from) - gapCost(from, after);
			let previous = -1;
			let next = ordered.length;
			for (const position of positions) {
				if (position === from) continue;
				if (position < to) previous = position;
				else {
					next = position;
					break;
				}
			}
			delta += gapCost(previous, to) + gapCost(to, next) - gapCost(previous, next);
			return delta;
		}
		function move(player: number, from: number, to: number) {
			const positions = appearances[player];
			positions.splice(positions.indexOf(from), 1);
			const next = positions.findIndex((position) => position > to);
			positions.splice(next < 0 ? positions.length : next, 0, to);
		}
		for (let pass = 0; pass < 4; pass++) {
			let improved = false;
			for (let i = 0; i < ordered.length; i++) {
				for (let j = i + 1; j < Math.min(ordered.length, i + count * 2); j++) {
					const fromFirst = ordered[i].active.filter(
						(player) => !ordered[j].active.includes(player)
					);
					const fromSecond = ordered[j].active.filter(
						(player) => !ordered[i].active.includes(player)
					);
					const delta =
						fromFirst.reduce((sum, player) => sum + moveCost(player, i, j), 0) +
						fromSecond.reduce((sum, player) => sum + moveCost(player, j, i), 0);
					if (delta >= 0) continue;
					fromFirst.forEach((player) => move(player, i, j));
					fromSecond.forEach((player) => move(player, j, i));
					[ordered[i], ordered[j]] = [ordered[j], ordered[i]];
					improved = true;
				}
			}
			if (!improved) break;
		}
	}
	return ordered.map(({ round }) => round);
}

/** Repack intact fixtures when whole rounds leave uneven playing time or empty courts. */
function repackBooking(
	rounds: IndexedRound[],
	count: number,
	limit: number,
	slotsPerMatch = 4
): IndexedRound[] {
	const fixtures = rounds.flat().map((match) => {
		const players = match.flat();
		return { match, players, mask: players.reduce((mask, id) => mask | (1n << BigInt(id)), 0n) };
	});
	const courts = Math.max(...rounds.map((round) => round.length));
	limit = Math.min(limit, Math.ceil(fixtures.length / courts));
	const slots = Math.min(fixtures.length, limit * courts) * slotsPerMatch;
	const minimum = Math.floor(slots / count);
	const maximum = Math.ceil(slots / count);
	// Bound recursion separately from the work budget and skip draws deeper than that bound.
	const nodeLimit = Math.min(512, Math.max(200, 2 * limit * (courts + 2)));
	if (minimum > limit || limit * (courts + 2) > nodeLimit) return rounds;
	// Fixed seed: the preview and the actual draw must agree on every device.
	let seed = 1;
	let workLeft = 6_000_000;
	for (let attempt = 0; attempt < 512 && workLeft > 0; attempt++) {
		const played = Array<number>(count).fill(0);
		const remaining = new Set(fixtures);
		const booked: IndexedRound[] = [];
		let result: IndexedRound[] | undefined;
		let nodes = 0;
		function fillBooking(): boolean {
			if (booked.length === limit) {
				if (played.some((games) => games < minimum)) return false;
				const tail = packMatches(
					[...remaining].map((game) => game.match),
					courts,
					rounds.length - limit
				);
				workLeft -= remaining.size * remaining.size * 32;
				if (tail.length > rounds.length - limit) return false;
				result = [...orderRounds(booked, count), ...orderRounds(tail, count)];
				return true;
			}
			if (++nodes > nodeLimit || workLeft <= 0) return false;
			const laterRounds = limit - booked.length - 1;
			let required = 0n;
			for (let id = 0; id < count; id++) {
				if (played[id] + laterRounds < minimum) required |= 1n << BigInt(id);
			}
			const size = Math.min(courts, fixtures.length - booked.length * courts);
			const pool = [...remaining]
				.filter((f) => f.players.every((id) => played[id] < maximum))
				.map((fixture) => {
					seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
					const priority = fixture.players.reduce(
						(score, id) =>
							score -
							played[id] -
							(played[id] >= minimum ? 2 : 0) +
							(required & (1n << BigInt(id)) ? 2 : 0),
						(2 * seed) / 0x100000000
					);
					return { fixture, priority };
				})
				.sort((a, b) => b.priority - a.priority)
				.map((entry) => entry.fixture);
			workLeft -= remaining.size;
			const selected: typeof fixtures = [];
			function fillRound(available: typeof fixtures, missing: bigint): boolean {
				if (++nodes > nodeLimit || workLeft <= 0) return false;
				if (selected.length === size) {
					if (missing !== 0n) return false;
					for (const game of selected) {
						remaining.delete(game);
						for (const id of game.players) played[id]++;
					}
					booked.push(selected.map((game) => game.match));
					// Revisit an earlier round when its choices strand a later round.
					if (fillBooking()) return true;
					booked.pop();
					for (const game of selected) {
						remaining.add(game);
						for (const id of game.players) played[id]--;
					}
					return false;
				}
				// Prioritize players who must play every remaining round.
				const requiredPlayer = missing & -missing;
				for (const [i, game] of available.entries()) {
					if (workLeft <= 0 || nodes > nodeLimit) break;
					if (requiredPlayer !== 0n && (requiredPlayer & game.mask) === 0n) continue;
					const nextMissing = missing & ~game.mask;
					if (selected.length + 1 === size && nextMissing !== 0n) continue;
					selected.push(game);
					workLeft -= available.length;
					const compatible = available.filter(
						(other, j) => (requiredPlayer !== 0n || j > i) && (game.mask & other.mask) === 0n
					);
					if (fillRound(compatible, nextMissing)) return true;
					selected.pop();
				}
				return false;
			}
			return fillRound(pool, required);
		}
		if (fillBooking()) return result!;
	}
	return rounds;
}

/** Keep the full draw, selecting the fullest, most even set of rounds for the booking. */
function prioritizeBooking(
	rounds: IndexedRound[],
	count: number,
	limit: number,
	slotsPerMatch = 4
): IndexedRound[] {
	if (!(limit > 0 && limit < rounds.length)) return rounds;
	const entries = rounds.map((round, index) => ({ index, active: round.flat(2), round }));
	const originalCounts = Array<number>(count).fill(0);
	for (const { active } of entries.slice(0, limit)) for (const id of active) originalCounts[id]++;
	let best = entries;
	// Within a one-game spread prefer more playing time. Keep the original order on an exact tie.
	let bestSpread = Math.max(1, Math.max(...originalCounts) - Math.min(...originalCounts));
	let bestSlots = originalCounts.reduce((sum, games) => sum + games, 0);
	let bestCost = originalCounts.reduce((sum, games) => sum + games * games, 0);
	const maxBookedSlots =
		Math.min(rounds.flat().length, limit * Math.max(...rounds.map((round) => round.length))) *
		slotsPerMatch;
	let bestFull = entries;
	let bestFullSpread = Infinity;
	let bestFullCost = Infinity;
	const attempts = count <= 32 && rounds.length <= 128 ? Math.min(16, rounds.length) : 1;
	for (let attempt = 0; attempt < attempts; attempt++) {
		const start = Math.floor((attempt * entries.length) / attempts);
		const candidates = [...entries.slice(start), ...entries.slice(0, start)].sort(
			(a, b) => b.active.length - a.active.length
		);
		const booked = candidates.slice(0, limit);
		const later = candidates.slice(limit);
		const played = Array<number>(count).fill(0);
		for (const { active } of booked) for (const id of active) played[id]++;
		// A swap of equally full rounds preserves court use. Minimize squared game counts.
		for (let pass = 0; pass < 32; pass++) {
			if (Math.max(...played) - Math.min(...played) <= 1) break;
			let bestGain = 0;
			let swap: [number, number] | undefined;
			let comparisons = 0;
			for (let i = 0; i < booked.length && comparisons < 12000; i++) {
				const from = booked[i].active;
				for (let j = 0; j < later.length && comparisons++ < 12000; j++) {
					const to = later[j].active;
					if (from.length !== to.length) continue;
					let gain = 0;
					for (const id of from) if (!to.includes(id)) gain += 2 * played[id] - 1;
					for (const id of to) if (!from.includes(id)) gain -= 2 * played[id] + 1;
					if (gain > bestGain) {
						bestGain = gain;
						swap = [i, j];
					}
				}
			}
			if (!swap) break;
			const [i, j] = swap;
			for (const id of booked[i].active) played[id]--;
			for (const id of later[j].active) played[id]++;
			[booked[i], later[j]] = [later[j], booked[i]];
		}
		const keepOrder = (group: typeof entries) => group.sort((a, b) => a.index - b.index);
		const cost = played.reduce((sum, games) => sum + games * games, 0);
		const spread = Math.max(1, Math.max(...played) - Math.min(...played));
		const slots = played.reduce((sum, games) => sum + games, 0);
		if (spread < bestFullSpread || (spread === bestFullSpread && cost < bestFullCost)) {
			bestFullSpread = spread;
			bestFullCost = cost;
			bestFull = [...keepOrder([...booked]), ...keepOrder([...later])];
		}
		if (
			(slots > bestSlots && spread <= 1) ||
			(spread < bestSpread && slots >= bestSlots) ||
			(spread === bestSpread && (slots > bestSlots || (slots === bestSlots && cost < bestCost)))
		) {
			bestSpread = spread;
			bestSlots = slots;
			bestCost = cost;
			best = [...keepOrder([...booked]), ...keepOrder([...later])];
		}
		if (Math.max(...played) - Math.min(...played) <= 1 && slots === maxBookedSlots) break;
	}
	const ordered = best.map((entry) => entry.round);
	if (bestSpread > 1 || bestSlots < maxBookedSlots) {
		const target = bestSlots < maxBookedSlots ? bestFull.map((entry) => entry.round) : ordered;
		const repacked = repackBooking(target, count, limit, slotsPerMatch);
		if (repacked !== target) return repacked;
	}
	return ordered;
}

function materializeRounds(
	rounds: IndexedRound[],
	players: Player[],
	bookedRounds = 0,
	slotsPerMatch = 4
): Round[] {
	const ordered = orderRounds(rounds, players.length);
	return prioritizeBooking(ordered, players.length, bookedRounds, slotsPerMatch).map(
		(round, index) => {
			const active = new Set(round.flat(2));
			return {
				number: index + 1,
				matches: round.map(([team1, team2], court) => ({
					court: court + 1,
					team1: team1.map((player) => players[player]),
					team2: team2.map((player) => players[player])
				})),
				byes: players.filter((_, player) => !active.has(player))
			};
		}
	);
}

export const DEFAULT_AMERICANO_LEVEL = 5;

export function americanoLevel(player: Pick<Player, 'skill'>): number {
	const level = player.skill;
	return typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= 10
		? level
		: DEFAULT_AMERICANO_LEVEL;
}

/** Exchange intact partnerships while keeping opponent coverage across the full cycle. */
function balanceOpponents(groups: IndexedRound[], players: Player[]): IndexedRound[] {
	const levels = players.map(americanoLevel);
	if (levels.every((level) => level === levels[0])) return groups;
	const meetings = levels.map(() => Array<number>(levels.length).fill(0));
	function record([a, b]: IndexedMatch, delta: number) {
		for (const p of a)
			for (const q of b) {
				meetings[p][q] += delta;
				meetings[q][p] += delta;
			}
	}
	for (const group of groups) for (const match of group) record(match, 1);
	const strength = ([p, q]: number[]) => levels[p] + levels[q];
	const gap = ([a, b]: IndexedMatch) => Math.abs(strength(a) - strength(b));
	const withinRepeatLimit = ([a, b]: IndexedMatch) =>
		a.every((p) => b.every((q) => meetings[p][q] <= 4));
	const stillMeet = ([a, b]: IndexedMatch) => a.every((p) => b.every((q) => meetings[p][q] > 0));
	const result = groups.map((group) => [...group]);
	const worstGap = (group: IndexedRound) =>
		group.reduce((max, match) => Math.max(max, gap(match)), 0);
	// Spend the available opponent swaps on the most uneven matches first.
	for (const matches of [...result].sort((a, b) => worstGap(b) - worstGap(a))) {
		const order = matches.map((_, i) => i).sort((i, j) => gap(matches[j]) - gap(matches[i]));
		for (const [index, i] of order.entries()) {
			for (const j of order.slice(index + 1)) {
				const first = matches[i],
					second = matches[j];
				const [a, b] = first,
					[c, d] = second;
				const options: IndexedRound[] = [
					[
						[a, c],
						[b, d]
					],
					[
						[a, d],
						[b, c]
					]
				];
				const oldMax = Math.max(gap(first), gap(second));
				const oldSum = gap(first) + gap(second);
				if (!oldMax) continue;
				options.sort(
					(x, y) => worstGap(x) - worstGap(y) || gap(x[0]) + gap(x[1]) - gap(y[0]) - gap(y[1])
				);
				for (const [left, right] of options) {
					const max = Math.max(gap(left), gap(right)),
						sum = gap(left) + gap(right);
					if (max > oldMax || sum > oldSum || (max === oldMax && sum === oldSum)) continue;
					if ([left, right].some((match) => new Set(match.flat()).size !== 4)) continue;
					record(first, -1);
					record(second, -1);
					record(left, 1);
					record(right, 1);
					if (
						stillMeet(first) &&
						stillMeet(second) &&
						withinRepeatLimit(left) &&
						withinRepeatLimit(right)
					) {
						matches[i] = left;
						matches[j] = right;
						break;
					}
					record(left, -1);
					record(right, -1);
					record(first, 1);
					record(second, 1);
				}
			}
		}
	}
	return result;
}

// A whist design: every partnership occurs once and every opponent occurs twice.
const EIGHT_PLAYER_ROUNDS: IndexedRound[] = [
	[
		[
			[0, 1],
			[2, 3]
		],
		[
			[4, 5],
			[6, 7]
		]
	],
	[
		[
			[0, 2],
			[4, 6]
		],
		[
			[1, 3],
			[5, 7]
		]
	],
	[
		[
			[0, 3],
			[4, 7]
		],
		[
			[1, 2],
			[5, 6]
		]
	],
	[
		[
			[0, 4],
			[1, 5]
		],
		[
			[2, 6],
			[3, 7]
		]
	],
	[
		[
			[0, 5],
			[2, 7]
		],
		[
			[1, 4],
			[3, 6]
		]
	],
	[
		[
			[0, 6],
			[3, 5]
		],
		[
			[1, 7],
			[2, 4]
		]
	],
	[
		[
			[0, 7],
			[1, 6]
		],
		[
			[2, 5],
			[3, 4]
		]
	]
];

/**
 * Generate a complete partnership cycle with equal game counts.
 * Where n(n - 1) is not divisible by four, add the smallest regular set of
 * repeated partnerships: one extra partner per player for n = 4k + 2, two for
 * n = 4k + 3. No scheduled partnership is discarded for a court shortage.
 */
export function generateAmericanoSchedule(config: AmericanoConfig): Round[] {
	const players = config.players.filter((player) => !player.isBye);
	const count = players.length;
	const courts = Math.min(Math.floor(config.courts), Math.floor(count / 4));
	if (count < 4 || !Number.isFinite(courts) || courts < 1) return [];
	if (count === 8) {
		return materializeRounds(
			(config.balanceByLevel === true
				? balanceOpponents(EIGHT_PLAYER_ROUNDS, players)
				: EIGHT_PLAYER_ROUNDS
			).flatMap((round) =>
				Array.from({ length: Math.ceil(round.length / courts) }, (_, index) =>
					round.slice(index * courts, (index + 1) * courts)
				)
			),
			players,
			config.bookedRounds
		);
	}

	const opponents = Array.from({ length: count }, () => Array<number>(count).fill(0));
	// Missing opponents cost more than a third meeting, avoiding isolated subgroups.
	const exposureCost = (meetings: number) => (meetings === 0 ? 8 : meetings ** 2);
	function changeOpponents([team1, team2]: IndexedMatch, change: number): number {
		let delta = 0;
		for (const a of team1) {
			for (const b of team2) {
				const before = opponents[a][b];
				delta += exposureCost(before + change) - exposureCost(before);
				opponents[a][b] += change;
				opponents[b][a] += change;
			}
		}
		return delta;
	}
	function matchCost([team1, team2]: IndexedMatch): number {
		return team1.reduce(
			(sum, a) =>
				sum +
				team2.reduce(
					(total, b) => total + exposureCost(opponents[a][b] + 1) - exposureCost(opponents[a][b]),
					0
				),
			0
		);
	}
	function pairTeams(pairs: Partnership[]): IndexedRound {
		const matches: IndexedRound = [];
		// Backtrack when the last two partnerships overlap instead of dropping them.
		function pairRemaining(remaining: Partnership[]): boolean {
			if (!remaining.length) return true;
			const [team, ...rest] = remaining;
			const candidates = rest
				.map((other, index) => ({ other, index, cost: matchCost([team, other]) }))
				.filter(({ other }) => team.every((player) => !other.includes(player)))
				.sort((a, b) => a.cost - b.cost);
			for (const { other, index } of candidates) {
				const match: IndexedMatch = [team, other];
				changeOpponents(match, 1);
				matches.push(match);
				if (pairRemaining(rest.filter((_, i) => i !== index))) return true;
				matches.pop();
				changeOpponents(match, -1);
			}
			return false;
		}
		if (!pairRemaining(pairs)) throw new Error('Unable to pair Americano partnerships');
		return matches;
	}

	const logicalRounds: IndexedRound[] = [];
	const deferred: Partnership[] = [];
	const deferredCount = Array<number>(count).fill(0);
	for (const pairs of roundRobinPairs(count)) {
		if (pairs.length % 2) {
			pairs.sort(
				(a, b) =>
					deferredCount[a[0]] + deferredCount[a[1]] - deferredCount[b[0]] - deferredCount[b[1]]
			);
			const [pair] = pairs.splice(0, 1);
			deferred.push(pair);
			pair.forEach((player) => deferredCount[player]++);
		}
		// With one usable court, choose opponents from the complete partnership pool.
		if (count < 8) deferred.push(...pairs);
		else logicalRounds.push(pairTeams(pairs));
	}
	if (count % 4 === 2) {
		for (let player = 0; player < count; player += 2) deferred.push([player, player + 1]);
	} else if (count % 4 === 3) {
		for (let player = 0; player < count; player++) deferred.push([player, (player + 1) % count]);
	}
	if (count < 8) deferred.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	const extraMatches = pairTeams(deferred);

	// Swap opposing teams, retaining every partnership and each logical round's players.
	// The deferred pool is packed afterwards, so swaps there may change round membership.
	for (let pass = 0; pass < (count <= 32 ? 20 : count <= 64 ? 2 : 1); pass++) {
		let improved = false;
		for (const group of [...logicalRounds, extraMatches]) {
			for (let i = 0; i < group.length; i++) {
				for (let j = i + 1; j < group.length; j++) {
					const original: IndexedRound = [group[i], group[j]];
					const [[a, b], [c, d]] = original;
					const removed = changeOpponents(original[0], -1) + changeOpponents(original[1], -1);
					let best = original;
					let bestDelta = 0;
					const alternatives: IndexedRound[] = [
						[
							[a, c],
							[b, d]
						],
						[
							[a, d],
							[b, c]
						]
					];
					for (const alternative of alternatives) {
						if (alternative.some((match) => new Set(match.flat()).size !== 4)) continue;
						const delta =
							removed + changeOpponents(alternative[0], 1) + changeOpponents(alternative[1], 1);
						changeOpponents(alternative[1], -1);
						changeOpponents(alternative[0], -1);
						if (delta < bestDelta) {
							best = alternative;
							bestDelta = delta;
						}
					}
					[group[i], group[j]] = best;
					changeOpponents(best[0], 1);
					changeOpponents(best[1], 1);
					if (best !== original) improved = true;
				}
			}
		}
		if (!improved) break;
	}

	const rounds: IndexedRound[] = [];
	const groups = [...logicalRounds, extraMatches];
	// On a single court the teams can change opponents before rounds are split.
	// With several courts, pack first so the swaps preserve every round's capacity and byes.
	const balanced =
		config.balanceByLevel === true && courts === 1 ? balanceOpponents(groups, players) : groups;
	const overflow = [...balanced[balanced.length - 1]];
	for (const round of balanced.slice(0, -1)) {
		for (let i = 0; i < round.length; i += courts) {
			const chunk = round.slice(i, i + courts);
			if (chunk.length === courts) rounds.push(chunk);
			else overflow.push(...chunk);
		}
	}
	rounds.push(...packMatches(overflow, courts));
	return materializeRounds(
		config.balanceByLevel === true && courts > 1 ? balanceOpponents(rounds, players) : rounds,
		players,
		config.bookedRounds
	);
}

/** Generate every team-v-team meeting once, splitting court-limited rounds. */
export function generateTeamSchedule(config: AmericanoConfig): Round[] {
	const players = config.players.filter((player) => !player.isBye);
	const courts = Math.min(Math.floor(config.courts), Math.floor(players.length / 2));
	if (players.length < 2 || !Number.isFinite(courts) || courts < 1) return [];
	const rounds: IndexedRound[] = [];
	const overflow: IndexedMatch[] = [];
	for (const pairs of roundRobinPairs(players.length)) {
		for (let start = 0; start < pairs.length; start += courts) {
			const chunk: IndexedRound = pairs.slice(start, start + courts).map(([a, b]) => [[a], [b]]);
			if (chunk.length === courts) rounds.push(chunk);
			else overflow.push(...chunk);
		}
	}
	rounds.push(...packMatches(overflow, courts));
	return materializeRounds(rounds, players, config.bookedRounds, 2);
}
