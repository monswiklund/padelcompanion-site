/** Dynamic Team Mexicano pairing and court rotation. */
import { shuffleArray } from '../../shared/utils';
import { compareStandings, rankingValue } from './playerStats';

interface Player {
	id: string | number;
	name: string;
	points?: number;
	wins?: number;
	draws?: number;
	pointsLost?: number;
	matchPoints?: number;
	played?: number;
	rotationCredit?: number;
	byeCount?: number;
	playedAgainst?: (string | number)[];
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
type Pair = [Player, Player];

export function generateTeamMexicanoFirstRound(players: Player[], courts: number): Round[] {
	const teams = [...players];
	shuffleArray(teams);
	const selected = teams.slice(0, Math.max(0, Math.floor(courts)) * 2);
	const pairs: Pair[] = [];
	for (let i = 0; i < selected.length - 1; i += 2) pairs.push([selected[i], selected[i + 1]]);
	return [toRound(players, pairs, 1)];
}

export interface TeamMexicanoNextRoundConfig {
	leaderboard: Player[];
	manualByes: (string | number)[];
	courts: number;
	scheduleLength?: number;
	pairingStrategy?: 'optimal' | 'oneThree' | 'oneTwo' | 'oneFour';
	maxRepeats?: number;
	strictStrategy?: boolean;
	rankingCriteria?: string;
	tiebreaker?: 'difference' | 'most_won' | 'shared';
}
const compareScores = (a: number[], b: number[]) => {
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
	return 0;
};
function repeatCount(a: Player, b: Player) {
	const aId = String(a.id);
	const bId = String(b.id);
	return Math.max(
		a.playedAgainst?.filter((id) => String(id) === bId).length || 0,
		b.playedAgainst?.filter((id) => String(id) === aId).length || 0
	);
}
function pairScore([a, b]: Pair, maxRepeats: number, rankingCriteria = 'points') {
	const repeats = repeatCount(a, b);
	const aLast = a.playedAgainst?.at(-1);
	const bLast = b.playedAgainst?.at(-1);
	return [
		Number(maxRepeats < 99 && repeats > maxRepeats),
		Number(
			(aLast != null && String(aLast) === String(b.id)) ||
				(bLast != null && String(bLast) === String(a.id))
		),
		repeats,
		Math.abs(rankingValue(a, rankingCriteria) - rankingValue(b, rankingCriteria))
	];
}
function roundScore(pairs: Pair[], maxRepeats: number, rankingCriteria = 'points') {
	return pairs.reduce(
		(total, pair) =>
			pairScore(pair, maxRepeats, rankingCriteria).map((value, index) => value + total[index]),
		[0, 0, 0, 0]
	);
}
// At the end of an equally rested cohort, avoid leaving its last teams with
// an avoidable repeat in the next round. This exact lookahead is capped at six teams.
function completionScore(
	teams: Player[],
	maxRepeats: number,
	rankingCriteria = 'points'
): number[] {
	if (teams.length < 2) return [0, 0, 0, 0];
	const [first, ...others] = teams;
	let best: number[] | undefined;
	for (const opponent of others) {
		const rest = completionScore(
			others.filter((team) => team !== opponent),
			maxRepeats,
			rankingCriteria
		);
		const score = pairScore([first, opponent], maxRepeats, rankingCriteria).map(
			(value, i) => value + rest[i]
		);
		if (!best || compareScores(score, best) < 0) best = score;
	}
	return best!;
}

function toRound(players: Player[], pairs: Pair[], number: number): Round {
	const matches = pairs.map(([a, b], i) => ({ court: i + 1, team1: [a], team2: [b] }));
	const active = new Set(pairs.flatMap((pair) => pair.map((p) => String(p.id))));
	return { number, matches, byes: players.filter((p) => !active.has(String(p.id))) };
}

export function generateTeamMexicanoNextRound(config: TeamMexicanoNextRoundConfig): Round {
	const {
		leaderboard,
		manualByes,
		courts,
		scheduleLength = 0,
		pairingStrategy = 'optimal',
		maxRepeats = 99,
		strictStrategy = false,
		rankingCriteria = 'points',
		tiebreaker
	} = config;
	const excluded = new Set(manualByes.map(String));
	const available = leaderboard.filter((team) => !excluded.has(String(team.id)));
	const count = Math.min(Math.max(0, Math.floor(courts)), Math.floor(available.length / 2));
	const pairs: Pair[] = [];
	const fairness = (a: Player, b: Player) =>
		(a.played || 0) + (a.rotationCredit || 0) - (b.played || 0) - (b.rotationCredit || 0) ||
		(b.byeCount || 0) - (a.byeCount || 0);
	const values = available.map((p) => rankingValue(p, rankingCriteria)).sort((a, b) => b - a);
	const gaps = values
		.slice(1)
		.map((v, i) => values[i] - v)
		.sort((a, b) => a - b);
	const allowance = gaps.length ? gaps[Math.floor((gaps.length - 1) / 2)] : 0;

	for (let court = 0; court < count; court++) {
		available.sort((a, b) => fairness(a, b) || compareStandings(a, b, rankingCriteria, tiebreaker));
		const a = available.shift()!;
		// Selection precedes standings: all equally rested teams can rotate onto a limited court.
		const eligible = available.filter((team) => fairness(team, available[0]) === 0);
		const aVal = rankingValue(a, rankingCriteria);
		const minGap = Math.min(...eligible.map((b) => Math.abs(aVal - rankingValue(b, rankingCriteria))));
		const opponents = eligible.filter(
			(b) => Math.abs(aVal - rankingValue(b, rankingCriteria)) <= minGap + allowance + 1e-9
		);
		const selectionScore = (opponent: Player) => {
			const score = pairScore([a, opponent], maxRepeats, rankingCriteria);
			if (eligible.length > 7 || eligible.length % 2 === 0) return score;
			const rest = completionScore(
				eligible.filter((team) => team !== opponent),
				maxRepeats,
				rankingCriteria
			);
			return score.map((value, i) => value + rest[i]);
		};
		opponents.sort((b, c) => compareScores(selectionScore(b), selectionScore(c)));
		const b = opponents[0];
		available.splice(available.indexOf(b), 1);
		pairs.push([a, b]);
	}

	const selected = pairs.flat().sort((a, b) => compareStandings(a, b, rankingCriteria, tiebreaker));
	let result: Pair[] = pairs;
	if (pairingStrategy !== 'optimal') {
		result = [];
		for (let i = 0; i < selected.length; i += 4) {
			const [a, b, c, d] = selected.slice(i, i + 4);
			if (!c) {
				result.push([a, b]);
				continue;
			}
			const patterns: Record<string, Pair[]> = {
				oneTwo: [
					[a, b],
					[c, d]
				],
				oneThree: [
					[a, c],
					[b, d]
				],
				oneFour: [
					[a, d],
					[b, c]
				]
			};
			const preferred = patterns[pairingStrategy];
			const score = roundScore(preferred, maxRepeats, rankingCriteria);
			result.push(
				...(strictStrategy || (score[0] === 0 && score[1] === 0)
					? preferred
					: Object.values(patterns).sort((left, right) =>
							compareScores(
								roundScore(left, maxRepeats, rankingCriteria),
								roundScore(right, maxRepeats, rankingCriteria)
							)
						)[0])
			);
		}
	} else {
		// Repair greedy dead ends by exchanging opponents between two matches.
		// This keeps court use and participant selection unchanged.
		let changed = true;
		for (let pass = 0; changed && pass < result.length; pass++) {
			changed = false;
			for (let i = 0; i < result.length; i++)
				for (let j = i + 1; j < result.length; j++) {
					const [a, b] = result[i],
						[c, d] = result[j];
					const options: Pair[][] = [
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
					const maxGap =
						Math.max(
							...options[0].map(([x, y]) =>
								Math.abs(rankingValue(x, rankingCriteria) - rankingValue(y, rankingCriteria))
							)
						) + allowance;
					const legal = options.filter((option) =>
						option.every(
							([x, y]) =>
								Math.abs(rankingValue(x, rankingCriteria) - rankingValue(y, rankingCriteria)) <=
								maxGap + 1e-9
						)
					);
					legal.sort((left, right) =>
						compareScores(
							roundScore(left, maxRepeats, rankingCriteria),
							roundScore(right, maxRepeats, rankingCriteria)
						)
					);
					if (
						compareScores(
							roundScore(legal[0], maxRepeats, rankingCriteria),
							roundScore(options[0], maxRepeats, rankingCriteria)
						) < 0
					) {
						[result[i], result[j]] = legal[0];
						changed = true;
					}
				}
		}
	}
	// Place highest-ranked matchups on Court 1 instead of rested 0-pt teams.
	const orderedResult = result
		.map(([a, b]): Pair => (compareStandings(a, b, rankingCriteria, tiebreaker) <= 0 ? [a, b] : [b, a]))
		.sort(([a1, b1], [a2, b2]) => {
			const combinedVal =
				rankingValue(a2, rankingCriteria) +
				rankingValue(b2, rankingCriteria) -
				(rankingValue(a1, rankingCriteria) + rankingValue(b1, rankingCriteria));
			if (Math.abs(combinedVal) > 1e-9) return combinedVal;
			const combinedPts = (a2.points || 0) + (b2.points || 0) - ((a1.points || 0) + (b1.points || 0));
			if (combinedPts !== 0) return combinedPts;
			return (
				compareStandings(a1, a2, rankingCriteria, tiebreaker) ||
				compareStandings(b1, b2, rankingCriteria, tiebreaker)
			);
		});
	return toRound(leaderboard, orderedResult, scheduleLength + 1);
}
