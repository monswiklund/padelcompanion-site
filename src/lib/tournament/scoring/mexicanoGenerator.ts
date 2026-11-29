/** Dynamic Mexicano pairing with indivisible preferred partnerships. */
import { shuffleArray } from '../../shared/utils';
import { compareStandings, rankingValue, type Standing } from './playerStats';

interface Player {
	id: string | number;
	name: string;
	points?: number;
	wins?: number;
	draws?: number;
	pointsLost?: number;
	matchPoints?: number;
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

const average = (
	entity: Entity,
	field:
		| 'points'
		| 'wins'
		| 'draws'
		| 'pointsLost'
		| 'matchPoints'
		| 'played'
		| 'byeCount'
		| 'rotationCredit'
) => entity.players.reduce((sum, player) => sum + (player[field] || 0), 0) / entity.players.length;
const entityStanding = (entity: Entity): Standing =>
	entity.players.length === 1
		? entity.players[0]
		: {
				id: entity.players[0].id,
				points: average(entity, 'points'),
				wins: average(entity, 'wins'),
				draws: average(entity, 'draws'),
				pointsLost: average(entity, 'pointsLost'),
				matchPoints: average(entity, 'matchPoints'),
				played: average(entity, 'played')
			};
const compareScores = (a: number[], b: number[]) => {
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
	return 0;
};
function repeats(a: Player, b: Player, field: 'playedWith' | 'playedAgainst') {
	const aId = String(a.id);
	const bId = String(b.id);
	return Math.max(
		a[field]?.filter((id) => String(id) === bId).length || 0,
		b[field]?.filter((id) => String(id) === aId).length || 0
	);
}

function buildEntities(
	players: Player[],
	excluded: Set<string>,
	partners: PreferredPartner[]
) {
	const entities: Entity[] = [];
	const processed = new Set<string>();
	for (const player of players) {
		const id = String(player.id);
		if (processed.has(id) || excluded.has(id)) continue;
		const preference = partners.find(
			(pair) => String(pair.player1Id) === id || String(pair.player2Id) === id
		);
		const partnerId =
			preference &&
			(String(preference.player1Id) === id ? preference.player2Id : preference.player1Id);
		const partner =
			partnerId == null
				? undefined
				: players.find((p) => {
						const pId = String(p.id);
						return (
							pId === String(partnerId) &&
							pId !== id &&
							!processed.has(pId) &&
							!excluded.has(pId)
						);
					});
		const entity = { players: partner ? [player, partner] : [player] };
		entity.players.forEach((p) => processed.add(String(p.id)));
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

function pairingScore(
	pairing: Pairing,
	entities: Entity[],
	maxRepeats: number,
	rankingCriteria = 'points'
) {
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
		const t0Last = team[0].playedWith?.at(-1);
		const t1Last = team[1].playedWith?.at(-1);
		immediatePartners += Number(
			(t0Last != null && String(t0Last) === String(team[1].id)) ||
				(t1Last != null && String(t1Last) === String(team[0].id))
		);
	}
	for (const a of pairing.team1)
		for (const b of pairing.team2) {
			opponentRepeats += repeats(a, b, 'playedAgainst');
			const aId = String(a.id);
			const bId = String(b.id);
			immediateOpponents += Number(
				a.playedAgainst?.slice(-2).some((id) => String(id) === bId) ||
					b.playedAgainst?.slice(-2).some((id) => String(id) === aId)
			);
		}
	const sum = (team: Player[]) =>
		team.reduce((total, p) => total + rankingValue(p, rankingCriteria), 0);
	return [
		violations,
		immediatePartners,
		partnerRepeats,
		immediateOpponents,
		opponentRepeats,
		Math.abs(sum(pairing.team1) - sum(pairing.team2))
	];
}

function choosePairing(
	entities: Entity[],
	strategy: string,
	maxRepeats: number,
	strict: boolean,
	rankingCriteria = 'points',
	tiebreaker?: 'difference' | 'most_won' | 'shared'
) {
	const fixed = entities.filter((entity) => entity.players.length === 2);
	const singles = entities
		.filter((entity) => entity.players.length === 1)
		.flatMap((entity) => entity.players)
		.sort((a, b) => compareStandings(a, b, rankingCriteria, tiebreaker));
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
		score: pairingScore(pairing, entities, maxRepeats, rankingCriteria)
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
	courts: number,
	rankingCriteria = 'points',
	tiebreaker?: 'difference' | 'most_won' | 'shared'
): Match[] {
	const available = [...selected].sort((a, b) =>
		compareStandings(entityStanding(a), entityStanding(b), rankingCriteria, tiebreaker)
	);
	const matches: Match[] = [];
	const entityMetric = (entity: Entity) =>
		entity.players.reduce((sum, p) => sum + rankingValue(p, rankingCriteria), 0) /
		entity.players.length;
	const scores = available
		.flatMap((e) => e.players)
		.map((p) => rankingValue(p, rankingCriteria))
		.sort((a, b) => b - a);
	const gaps = scores
		.slice(1)
		.map((score, i) => scores[i] - score)
		.sort((a, b) => a - b);
	// Permit a nearby rank boundary to move; never bridge a large skill gap just for variety.
	const allowance = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 0;
	while (available.length) {
		const anchor = available[0];
		if (strategy !== 'optimal') {
			// Form 4-player rank blocks by standings first; non-strict fallback stays within the block.
			const block: Entity[] = [anchor];
			let needed = 4 - anchor.players.length;
			for (let i = 1; i < available.length && needed > 0; i++) {
				const candidate = available[i];
				if (candidate.players.length > needed) continue;
				const rest = available.filter((e, idx) => idx !== 0 && idx !== i && !block.includes(e));
				if (canFill(rest, needed - candidate.players.length)) {
					block.push(candidate);
					needed -= candidate.players.length;
				}
			}
			if (needed !== 0) break;
			const choice = choosePairing(
				block,
				strategy,
				maxRepeats,
				strict,
				rankingCriteria,
				tiebreaker
			);
			matches.push({
				court: matches.length + 1,
				team1: choice.pairing.team1,
				team2: choice.pairing.team2
			});
			for (const entity of block) available.splice(available.indexOf(entity), 1);
			continue;
		}
		// Keep the search bounded on large club lists. Tied ranks are shortlisted by
		// prior contact rather than their original array position.
		const candidates = available
			.slice(1)
			.sort(
				(a, b) =>
					Math.abs(entityMetric(anchor) - entityMetric(a)) -
						Math.abs(entityMetric(anchor) - entityMetric(b)) ||
					contact(anchor, a) - contact(anchor, b)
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
			if (group.spread > minSpread + allowance + 1e-9) continue;
			const choice = choosePairing(
				group.entities,
				strategy,
				maxRepeats,
				strict,
				rankingCriteria,
				tiebreaker
			);
			const score = [...choice.score, group.spread];
			if (!best || compareScores(score, best.score) < 0)
				best = { ...choice, score, entities: group.entities };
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
				const values = group.flatMap((e) => e.players).map((p) => rankingValue(p, rankingCriteria));
				groups.push({ entities: group, spread: Math.max(...values) - Math.min(...values) });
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
	const active = new Set(matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => String(p.id))));
	return [{ number: 1, matches, byes: players.filter((p) => !active.has(String(p.id))) }];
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
	rankingCriteria?: string;
	tiebreaker?: 'difference' | 'most_won' | 'shared';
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
		scheduleLength = 0,
		rankingCriteria = 'points',
		tiebreaker
	} = config;
	const entities = buildEntities(
		leaderboard,
		new Set(manualByes.map(String)),
		preferredPartners
	);
	const matches = createMatches(
		selectEntities(entities, courts),
		pairingStrategy,
		maxRepeats,
		strictStrategy,
		courts,
		rankingCriteria,
		tiebreaker
	);
	const active = new Set(matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => String(p.id))));
	return {
		number: scheduleLength + 1,
		matches,
		byes: leaderboard.filter((p) => !active.has(String(p.id)))
	};
}
