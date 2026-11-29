import type { TournamentState } from '$lib/stores/tournament.svelte';
import { generateAmericanoSchedule, generateTeamSchedule } from './scoring/americanoCore';
import { divisionRosterError, generateDivisionSchedule } from './scoring/divisionGenerator';
import { generateBracket } from './bracket/bracketGeneration';
import { fixedPairForecast, playerWithoutPartner } from './scoring/mexicanoGenerator';
import { divisionBuffer, roundMinutes } from './ui/components/scheduleTiming';

type Setup = Pick<
	TournamentState,
	'format' | 'players' | 'courts' | 'divisions' | 'balanceByLevel'
> &
	Partial<
		Pick<
			TournamentState,
			'scoringMode' | 'pointsPerMatch' | 'matchDuration' | 'bookingMinutes' | 'preferredPartners'
		>
	>;
type MatchCount = { name: string; min: number; max: number };

export function setupStartError(state: Setup): string {
	const { players, format, courts, divisions = [] } = state;
	const team = format === 'team' || format === 'teamMexicano';
	const minimum = team ? 2 : 4;
	if (format === 'division') {
		const error = divisionRosterError(players, divisions);
		if (error) return error;
		if (
			!divisions.length ||
			players.some((p) => p.divisionId && !divisions.some((d) => d.id === p.divisionId))
		)
			return 'Assign every team to a division before starting.';
		if (divisions.some((d) => !Number.isSafeInteger(d.courts) || d.courts < 1))
			return 'Give each division at least one court.';
		return '';
	}
	if (players.length < minimum)
		return `At least ${minimum} ${team ? 'teams' : 'players'} are required. Current count: ${players.length}.`;
	if (format !== 'winners-court' && (!Number.isSafeInteger(courts) || courts < 1))
		return 'Choose at least one available court.';
	if (format === 'mexicano' && state.preferredPartners?.length) {
		const player = playerWithoutPartner(players, state.preferredPartners);
		if (player)
			return `No match available for ${player.name}. Add a player or release a fixed pair.`;
	}
	return '';
}

export function bookingDuration(state: Setup) {
	return state.scoringMode !== 'time' && state.matchDuration === null
		? 0
		: roundMinutes({
				scoringMode: state.scoringMode ?? 'total',
				pointsPerMatch: state.pointsPerMatch ?? 24,
				matchDuration: state.matchDuration
			});
}

function roundsInBooking(state: Setup) {
	const duration = bookingDuration(state);
	const minutes = state.bookingMinutes ?? 0;
	if (
		!Number.isSafeInteger(duration) ||
		duration <= 0 ||
		!Number.isSafeInteger(minutes) ||
		minutes <= 0
	)
		return 0;
	let rounds = Math.floor(minutes / duration);
	while (rounds > 0 && rounds * duration + divisionBuffer(state.format, rounds) > minutes) rounds--;
	return rounds;
}

export function fixedSetupRounds(state: Setup) {
	if (state.format === 'division')
		return generateDivisionSchedule({ players: state.players, divisions: state.divisions ?? [] });
	const bookedRounds = roundsInBooking(state);
	return state.format === 'team'
		? generateTeamSchedule({
				players: state.players,
				courts: state.courts,
				bookedRounds
			})
		: generateAmericanoSchedule({
				players: state.players,
				courts: state.courts,
				balanceByLevel: state.balanceByLevel,
				bookedRounds
			});
}

export function bookingPlan(state: Setup) {
	const { players, format } = state;
	const team = ['team', 'teamMexicano', 'division'].includes(format);
	const unit = team ? 'team' : 'player';
	const count = players.length;
	const places = team || format === 'bracket' ? 2 : 4;
	const capacity = Math.floor(count / places);
	const courts =
		format === 'division'
			? (state.divisions ?? []).reduce((n, d) => n + d.courts, 0)
			: format === 'winners-court'
				? capacity
				: Math.min(state.courts, capacity);
	const slots = courts * places;
	const fitting = roundsInBooking(state);
	const counts: MatchCount[] = [];
	let bookedCounts: MatchCount[] = [];
	const hasBooking = (state.bookingMinutes ?? 0) > 0 && bookingDuration(state) > 0;
	// For each entrant, track when each match is guaranteed and when it could occur.
	const paths = new Map<string | number, { guaranteed: number[]; possible: number[] }>(
		players.map((p) => [p.id, { guaranteed: [], possible: [] }])
	);
	let rounds = 0;
	let note = '';
	const dynamic = ['mexicano', 'teamMexicano', 'winners-court'].includes(format);
	if (dynamic) {
		if (format === 'mexicano' && state.preferredPartners?.length && fitting > 0)
			bookedCounts = fixedPairForecast(players, state.preferredPartners, slots, fitting);
		note =
			'The draw is made round by round. Rest choices and late arrivals can change individual totals.';
	} else if (format === 'bracket') {
		const draw = generateBracket(players.map(({ id, name }) => ({ id, name })));
		const wave = new Map<number, number>();
		for (let level = 1; level <= draw.numRounds; level++) {
			const games = draw.matches.filter((m) => m.round === level && !m.isBye);
			games.forEach((m, i) => wave.set(m.id, rounds + 1 + Math.floor(i / courts)));
			rounds += Math.ceil(games.length / courts);
		}
		const byId = new Map(draw.matches.map((m) => [m.id, m]));
		for (const p of players) {
			const path = paths.get(p.id)!;
			let match = draw.matches.find((m) => m.team1Id === p.id || m.team2Id === p.id);
			while (match) {
				const when = wave.get(match.id);
				if (when) path.possible.push(when);
				match = match.nextMatchId == null ? undefined : byId.get(match.nextMatchId);
			}
			if (path.possible.length) path.guaranteed.push(path.possible[0]);
		}
		note =
			'Counts depend on advancement. The estimate finishes each bracket round before starting the next.';
	} else {
		const fixtures = fixedSetupRounds(state);
		for (const round of fixtures)
			for (const match of round.matches)
				for (const p of [...match.team1, ...match.team2]) {
					const path = paths.get(p.id)!;
					path.guaranteed.push(round.number);
					path.possible.push(round.number);
				}
		rounds = fixtures.length;
		if (format === 'division') {
			let semifinalWaves = 0;
			const divisions = state.divisions ?? [];
			for (const division of divisions) {
				const members = players.filter((p) => (p.divisionId || divisions[0]?.id) === division.id);
				if (members.length < 4) continue;
				const waves = Math.ceil(2 / Math.max(1, division.courts));
				semifinalWaves = Math.max(semifinalWaves, waves);
				for (const p of members) {
					const path = paths.get(p.id)!;
					path.possible.push(rounds + 1);
					if (members.length === 4) path.guaranteed.push(rounds + waves);
				}
			}
			if (semifinalWaves) {
				rounds += semifinalWaves + 1;
				for (const path of paths.values())
					if (path.possible.at(-1) === fixtures.length + 1) path.possible.push(rounds);
				note =
					'Includes semifinals and finals. Individual totals depend on qualification and advancement.';
			}
		}
	}
	if (!dynamic)
		for (const p of players) {
			const path = paths.get(p.id)!;
			counts.push({ name: p.name, min: path.guaranteed.length, max: path.possible.length });
			if (hasBooking && fitting < rounds)
				bookedCounts.push({
					name: p.name,
					min: path.guaranteed.filter((r) => r <= fitting).length,
					max: path.possible.filter((r) => r <= fitting).length
				});
		}
	return {
		unit,
		rounds,
		counts,
		bookedCounts,
		fitting,
		count,
		slots,
		courts,
		dynamic,
		note,
		paths,
		hasBooking
	};
}

export function matchGoalFeedback(plan: ReturnType<typeof bookingPlan>, goal: number) {
	if (!Number.isSafeInteger(goal) || goal < 1 || !plan.count) return '';
	if (plan.dynamic) {
		if (!plan.hasBooking)
			return 'Enter the booking length and round duration to estimate whether everyone can reach the goal.';
		const minimum = plan.bookedCounts.length
			? Math.min(...plan.bookedCounts.map((p) => p.min))
			: Math.floor((plan.fitting * plan.slots) / plan.count);
		return minimum >= goal
			? 'Everyone is expected to reach the goal within the booking.'
			: 'The rotation estimate falls short of the goal for at least one ' + plan.unit + '.';
	}
	const guaranteed = Math.min(...plan.counts.map((p) => p.min));
	if (guaranteed < goal)
		return `This draw guarantees ${guaranteed} ${guaranteed === 1 ? 'match' : 'matches'} per ${plan.unit}. The goal is higher.`;
	const needed = Math.max(...Array.from(plan.paths.values(), (path) => path.guaranteed[goal - 1]));
	const when = `Everyone reaches the goal by round ${needed}.`;
	if (!plan.hasBooking) return when;
	const extra = needed - plan.fitting;
	return extra > 0
		? `${when} ${extra} more ${extra === 1 ? 'round is' : 'rounds are'} needed beyond the booking.`
		: when + ' Fits within the booking.';
}
