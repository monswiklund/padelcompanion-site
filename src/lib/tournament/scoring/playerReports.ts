import { validateMatchScore, type ScoreValidationOptions } from './scoreValidation.ts';

type Entrant = { id: string | number; name: string };
type Sides = { team1: Entrant[]; team2: Entrant[] };
type Scores = { score1?: number | null; score2?: number | null };
type Court = Sides & Scores & { court: number };
type DrawMatch = Scores & {
	id: number;
	round: number;
	completed?: boolean;
	isBye?: boolean;
	team1Id?: Entrant['id'] | null;
	team2Id?: Entrant['id'] | null;
	team1?: Entrant | null;
	team2?: Entrant | null;
	winnerId?: Entrant['id'] | null;
	winner?: Entrant | null;
};
export interface ReportingState {
	format: string;
	isLocked?: boolean;
	completedAt?: number | null;
	allowPlayerReports?: boolean;
	players: Entrant[];
	scoringMode?: ScoreValidationOptions['scoringMode'];
	pointsPerMatch?: number;
	schedule?: { number: number; completed?: boolean; name?: string; matches: Court[] }[];
	bracket?: {
		matches?: DrawMatch[];
		matchesA?: DrawMatch[];
		matchesB?: DrawMatch[];
		winnersMatches?: DrawMatch[];
		losersMatches?: DrawMatch[];
		grandFinal?: DrawMatch | null;
	} | null;
	winnersCourt?: {
		sides: Record<
			string,
			{ round: number; courts: (Sides & { id: number; winner: 1 | 2 | null })[] }
		>;
	} | null;
}
export interface ScoreReport {
	key: string;
	playerId: string;
	score1: number;
	score2: number;
}
export interface ReportingMatch extends Sides, Scores {
	key: string;
	index: number;
	pool?: string;
	rules: ScoreValidationOptions;
}

export function currentReportingMatches(state: ReportingState): ReportingMatch[] {
	if (state.isLocked !== true || state.completedAt || (state as any).allowPlayerReports === false)
		return [];
	const matches: ReportingMatch[] = [];
	const roster = new Map(state.players.map((p) => [String(p.id), p]));
	function add(
		sides: Sides,
		scores: Scores,
		round: number,
		index: number,
		rules: ScoreValidationOptions,
		pool?: string
	) {
		if (
			![sides.team1, sides.team2].every(
				(team) =>
					Array.isArray(team) && team.length && team.every((p) => p && roster.has(String(p.id)))
			)
		)
			return;
		const key = JSON.stringify([
			state.format,
			round,
			pool,
			index,
			sides.team1.map((p) => p.id),
			sides.team2.map((p) => p.id)
		]);
		matches.push({
			key,
			team1: sides.team1,
			team2: sides.team2,
			score1: scores.score1,
			score2: scores.score2,
			index,
			rules,
			pool
		});
	}
	if (state.format === 'bracket') {
		const bracket = state.bracket;
		if (!bracket) return [];
		const bracketMatches: DrawMatch[] = [];
		const seenIds = new Set<number>();
		const collect = (list?: DrawMatch[] | null) => {
			if (!Array.isArray(list)) return;
			for (const m of list) {
				if (!m || (m.id != null && seenIds.has(m.id))) continue;
				if (m.id != null) seenIds.add(m.id);
				bracketMatches.push(m);
			}
		};
		collect(bracket.matches);
		collect(bracket.matchesA);
		collect(bracket.matchesB);
		collect(bracket.winnersMatches);
		collect(bracket.losersMatches);
		if (bracket.grandFinal) collect([bracket.grandFinal]);
		for (const m of bracketMatches) {
			const id1 = m.team1Id ?? m.team1?.id;
			const id2 = m.team2Id ?? m.team2?.id;
			const a = id1 != null ? roster.get(String(id1)) : undefined;
			const b = id2 != null ? roster.get(String(id2)) : undefined;
			const isCompleted = Boolean(m.completed) || m.winnerId != null || m.winner != null;
			if (a && b && !isCompleted && !m.isBye)
				add({ team1: [a], team2: [b] }, m, m.round, m.id, {
					scoringMode: 'time',
					pointsPerMatch: 0,
					requireWinner: true
				});
		}
	} else if (state.format === 'winners-court') {
		for (const [pool, side] of Object.entries(state.winnersCourt?.sides ?? {})) {
			if (!Array.isArray(side?.courts)) continue;
			side.courts.forEach(
				(court, i) =>
					court &&
					add(
						court,
						court.winner
							? { score1: Number(court.winner === 1), score2: Number(court.winner === 2) }
							: {},
						side.round,
						i,
						{ scoringMode: 'total', pointsPerMatch: 1, requireWinner: true },
						pool
					)
			);
		}
	} else {
		const round = Array.isArray(state.schedule) && state.schedule.at(-1);
		if (round && Array.isArray(round.matches) && !round.completed)
			round.matches.forEach(
				(m, i) =>
					m &&
					add(m, m, round.number, i, {
						scoringMode: state.scoringMode ?? 'total',
						pointsPerMatch: state.pointsPerMatch ?? 24,
						requireWinner: round.name === 'Semifinal' || round.name === 'Final'
					})
			);
	}
	return matches;
}

export function canReport(match: ReportingMatch) {
	return match.score1 == null && match.score2 == null;
}
export function playsMatch(match: ReportingMatch, playerId: string) {
	return [...match.team1, ...match.team2].some((p) => String(p.id) === playerId);
}
export function reportError(match: ReportingMatch, scores: Scores) {
	if (![scores.score1, scores.score2].every(Number.isSafeInteger))
		return 'Enter a whole number for each team.';
	return validateMatchScore(scores, match.rules);
}
