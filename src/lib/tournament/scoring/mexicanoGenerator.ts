/** Dynamic Mexicano pairing with indivisible preferred partnerships. */
import { shuffleArray } from '../../shared/utils';

interface Player {
	id: string | number;
	name: string;
	points?: number;
	byeCount?: number;
	played?: number;
	rotationCredit?: number;
	playedWith?: (string | number)[];
	playedAgainst?: (string | number)[];
	lockedCourt?: number;
}
interface PreferredPartner {
	player1Id: string | number;
	player2Id: string | number;
}
interface Entity {
	players: Player[];
}
interface Match {
	court: number;
	team1: Player[];
	team2: Player[];
}
interface Round {
	number: number;
	matches: Match[];
	byes: Player[];
}
interface Pairing {
	name: string;
	team1: Player[];
	team2: Player[];
}

const average = (entity: Entity, field: 'points' | 'played' | 'byeCount' | 'rotationCredit') =>
	entity.players.reduce((sum, player) => sum + (player[field] || 0), 0) / entity.players.length;
const compareScores = (a: number[], b: number[]) => {
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
	return 0;
};
function repeats(a: Player, b: Player, field: 'playedWith' | 'playedAgainst') {
	return Math.max(
		a[field]?.filter((id) => id === b.id).length || 0,
		b[field]?.filter((id) => id === a.id).length || 0
	);
}

function buildEntities(
	players: Player[],
	excluded: Set<string | number>,
	partners: PreferredPartner[]
) {
	const entities: Entity[] = [];
	const processed = new Set<string | number>();
	for (const player of players) {
		if (processed.has(player.id) || excluded.has(player.id)) continue;
		const id = String(player.id);
		const preference = partners.find(
			(pair) => String(pair.player1Id) === id || String(pair.player2Id) === id
		);
		const partnerId =
			preference &&
			(String(preference.player1Id) === id ? preference.player2Id : preference.player1Id);
		const partner =
			partnerId == null
				? undefined
				: players.find(
						(p) =>
							String(p.id) === String(partnerId) &&
							p.id !== player.id &&
							!processed.has(p.id) &&
							!excluded.has(p.id)
					);
		const entity = { players: partner ? [player, partner] : [player] };
		entity.players.forEach((p) => processed.add(p.id));
		entities.push(entity);
	}
	return entities;
}

export function playerWithoutPartner(
	players: Pick<Player, 'id' | 'name'>[],
	partners: PreferredPartner[]
) {
	const singles = buildEntities(players, new Set(), partners).filter(
		(entity) => entity.players.length === 1
	);
	return singles.length === 1 ? singles[0].players[0] : undefined;
}

/** Estimate an even rotation within the number of whole pairs that can fit each round. */
export function fixedPairForecast(
	players: Pick<Player, 'id' | 'name'>[],
	partners: PreferredPartner[],
	slots: number,
	rounds: number
) {
	const entities = buildEntities(players, new Set(), partners);
	const pairs = entities.filter((entry) => entry.players.length === 2).length;
	if (!pairs) return [];
	const singles = players.length - 2 * pairs;
	const minPairs = Math.max(0, Math.ceil((slots - singles) / 2));
	const maxPairs = Math.min(pairs, Math.floor(slots / 2));
	const idealPairs = (slots * pairs) / players.length;
	const pairGames = rounds * Math.min(maxPairs, Math.max(minPairs, idealPairs));
	return entities.flatMap((entity) => {
		const paired = entity.players.length === 2;
		const min = paired
			? Math.floor(pairGames) / pairs
			: (slots * rounds - 2 * Math.ceil(pairGames)) / singles;
		const max = paired
			? Math.ceil(pairGames) / pairs
			: (slots * rounds - 2 * Math.floor(pairGames)) / singles;
		return entity.players.map(({ name }) => ({ name, min: Math.floor(min), max: Math.ceil(max) }));
	});
}

// With entity sizes one and two, only capacity and odd-target parity constrain a fill.
function canFill(entities: Entity[], target: number) {
	const total = entities.reduce((sum, entity) => sum + entity.players.length, 0);
	return (
		target >= 0 &&
		target <= total &&
		(target % 2 === 0 || entities.some((entity) => entity.players.length === 1))
	);
}

function contact(a: Entity, b: Entity) {
	return a.players.reduce(
		(sum, player) =>
			sum +
			b.players.reduce(
				(total, other) =>
					total + repeats(player, other, 'playedWith') + repeats(player, other, 'playedAgainst'),
				0
			),
		0
	);
}

function selectEntities(entities: Entity[], courts: number) {
	const remaining = [...entities];
	const selected: Entity[] = [];
	const exposures = new Map(entities.map((entity) => [entity, 0]));
	let target =
		Math.min(
			Math.max(0, Math.floor(courts)),
			Math.floor(entities.reduce((sum, e) => sum + e.players.length, 0) / 4)
		) * 4;
	while (target > 0) {
		// Played count gives a late entrant priority without requiring accumulated byes.
		remaining.sort(
			(a, b) =>
				average(a, 'played') +
					average(a, 'rotationCredit') -
					average(b, 'played') -
					average(b, 'rotationCredit') ||
				average(b, 'byeCount') - average(a, 'byeCount') ||
				exposures.get(a)! / a.players.length - exposures.get(b)! / b.players.length
		);
		const index = remaining.findIndex(
			(entity, i) =>
				entity.players.length <= target &&
				canFill(
					remaining.filter((_, j) => i !== j),
					target - entity.players.length
				)
		);
		if (index === -1) break;
		const [entity] = remaining.splice(index, 1);
		selected.push(entity);
		target -= entity.players.length;
		for (const other of remaining)
			exposures.set(other, exposures.get(other)! + contact(entity, other));
	}
	return selected;
}

function pairingScore(pairing: Pairing, entities: Entity[], maxRepeats: number) {
	let violations = 0,
		immediatePartners = 0,
		partnerRepeats = 0,
		opponentRepeats = 0,
		immediateOpponents = 0;
	for (const team of [pairing.team1, pairing.team2]) {
		// Preferred partners remain together even when their repeat limit is exhausted.
		if (entities.some((e) => e.players.length === 2 && e.players.every((p) => team.includes(p))))
			continue;
		const count = repeats(team[0], team[1], 'playedWith');
		violations += Number(maxRepeats < 99 && count > maxRepeats);
		partnerRepeats += count;
		immediatePartners += Number(
			team[0].playedWith?.at(-1) === team[1].id || team[1].playedWith?.at(-1) === team[0].id
		);
	}
	for (const a of pairing.team1)
		for (const b of pairing.team2) {
			opponentRepeats += repeats(a, b, 'playedAgainst');
			immediateOpponents += Number(
				a.playedAgainst?.slice(-2).includes(b.id) || b.playedAgainst?.slice(-2).includes(a.id)
			);
		}
	const sum = (team: Player[]) => team.reduce((total, p) => total + (p.points || 0), 0);
	return [
		violations,
		immediatePartners,
		partnerRepeats,
		immediateOpponents,
		opponentRepeats,
		Math.abs(sum(pairing.team1) - sum(pairing.team2))
	];
}

function choosePairing(entities: Entity[], strategy: string, maxRepeats: number, strict: boolean) {
	const fixed = entities.filter((entity) => entity.players.length === 2);
	const singles = entities
		.filter((entity) => entity.players.length === 1)
		.flatMap((entity) => entity.players)
		.sort((a, b) => (b.points || 0) - (a.points || 0));
	const [a, b, c, d] = singles;
	const pairings: Pairing[] = fixed.length
		? [{ name: 'fixed', team1: fixed[0].players, team2: fixed[1]?.players || singles }]
		: [
				{ name: 'oneThree', team1: [a, c], team2: [b, d] },
				{ name: 'oneTwo', team1: [a, b], team2: [c, d] },
				{ name: 'oneFour', team1: [a, d], team2: [b, c] }
			];
	const scored = pairings.map((pairing) => ({
		pairing,
		score: pairingScore(pairing, entities, maxRepeats)
	}));
	const preferred = scored.find(({ pairing }) => pairing.name === strategy);
	if (preferred && (strict || (preferred.score[0] === 0 && preferred.score[1] === 0)))
		return preferred;
	return scored.sort((left, right) => compareScores(left.score, right.score))[0];
}

function createMatches(
	selected: Entity[],
	strategy: string,
	maxRepeats: number,
	strict: boolean,
	courts: number
): Match[] {
	const available = [...selected].sort((a, b) => average(b, 'points') - average(a, 'points'));
	const matches: Match[] = [];
	const scores = available
		.flatMap((e) => e.players)
		.map((p) => p.points || 0)
		.sort((a, b) => b - a);
	const gaps = scores
		.slice(1)
		.map((score, i) => scores[i] - score)
		.filter((gap) => gap > 0)
		.sort((a, b) => a - b);
	// Permit a nearby rank boundary to move; never bridge a large skill gap just for variety.
	const allowance = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 0;
	while (available.length) {
		const anchor = available[0];
		// Keep the search bounded on large club lists. Tied ranks are shortlisted by
		// prior contact rather than their original array position.
		const candidates = available
			.slice(1)
			.sort(
				(a, b) =>
					Math.abs(average(anchor, 'points') - average(a, 'points')) -
						Math.abs(average(anchor, 'points') - average(b, 'points')) ||
					(strict && strategy !== 'optimal' ? 0 : contact(anchor, a) - contact(anchor, b))
			);
		const pool = [anchor, ...candidates.slice(0, 11)];
		// A distant single may be required to complete a match with an anchored single.
		for (const size of [1, 2])
			for (const entity of candidates.filter((e) => e.players.length === size).slice(0, 3))
				if (!pool.includes(entity)) pool.push(entity);
		const groups: { entities: Entity[]; spread: number }[] = [];
		collect([anchor], 1, 4 - anchor.players.length);
		if (!groups.length) break;
		const minSpread = Math.min(...groups.map((group) => group.spread));
		let best: { pairing: Pairing; score: number[]; entities: Entity[] } | undefined;
		for (const group of groups) {
			if (group.spread > minSpread + (strict && strategy !== 'optimal' ? 0 : allowance)) continue;
			const choice = choosePairing(group.entities, strategy, maxRepeats, strict);
			const score = [...choice.score, group.spread];
			if (!best || compareScores(score, best.score) < 0)
				best = { ...choice, score, entities: group.entities };
			// Explicit strict patterns use standings order rather than history to form groups.
			if (strict && strategy !== 'optimal') break;
		}
		if (!best) break;
		matches.push({
			court: matches.length + 1,
			team1: best.pairing.team1,
			team2: best.pairing.team2
		});
		for (const entity of best.entities) available.splice(available.indexOf(entity), 1);

		function collect(group: Entity[], start: number, needed: number) {
			if (needed === 0) {
				const points = group.flatMap((e) => e.players).map((p) => p.points || 0);
				groups.push({ entities: group, spread: Math.max(...points) - Math.min(...points) });
				return;
			}
			for (let i = start; i < pool.length; i++)
				if (pool[i].players.length <= needed)
					collect([...group, pool[i]], i + 1, needed - pool[i].players.length);
		}
	}

	const assigned = new Set<number>();
	const pending: Match[] = [];
	for (const match of matches) {
		const lock = [...match.team1, ...match.team2].find((p) => p.lockedCourt)?.lockedCourt;
		if (lock && Number.isInteger(lock) && lock > 0 && lock <= courts && !assigned.has(lock)) {
			match.court = lock;
			assigned.add(lock);
		} else pending.push(match);
	}
	for (const match of pending) {
		let court = 1;
		while (assigned.has(court)) court++;
		match.court = court;
		assigned.add(court);
	}
	return matches.sort((a, b) => a.court - b.court);
}

export function generateMexicanoFirstRound(
	players: Player[],
	courts: number,
	preferredPartners: PreferredPartner[] = []
): Round[] {
	const entities = buildEntities(players, new Set(), preferredPartners);
	shuffleArray(entities);
	const matches = createMatches(selectEntities(entities, courts), 'optimal', 99, false, courts);
	const active = new Set(matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id)));
	return [{ number: 1, matches, byes: players.filter((p) => !active.has(p.id)) }];
}

export interface MexicanoNextRoundConfig {
	leaderboard: Player[];
	manualByes: (string | number)[];
	courts: number;
	preferredPartners?: PreferredPartner[];
	pairingStrategy?: string;
	maxRepeats?: number;
	strictStrategy?: boolean;
	scheduleLength?: number;
}
export function generateMexicanoNextRound(config: MexicanoNextRoundConfig): Round {
	const {
		leaderboard,
		manualByes,
		courts,
		preferredPartners = [],
		pairingStrategy = 'optimal',
		maxRepeats = 99,
		strictStrategy = false,
		scheduleLength = 0
	} = config;
	const entities = buildEntities(leaderboard, new Set(manualByes), preferredPartners);
	const matches = createMatches(
		selectEntities(entities, courts),
		pairingStrategy,
		maxRepeats,
		strictStrategy,
		courts
	);
	const active = new Set(matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id)));
	return {
		number: scheduleLength + 1,
		matches,
		byes: leaderboard.filter((p) => !active.has(p.id))
	};
}
