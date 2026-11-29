import type { Match, Round, TournamentState } from '$lib/stores/tournament.svelte';
import type { WCSideState } from './winnersCourt/winnersCourtCore';
import { getCourtDisplayName } from './courtNames';

export function followPlayer(state: TournamentState, id: string) {
	const isPlayer = (p: { id: string | number }) => String(p.id) === id;
	const includesPlayer = (match: Pick<Match, 'team1' | 'team2'>) =>
		match.team1.some(isPlayer) || match.team2.some(isPlayer);
	function matchup(match: Pick<Match, 'team1' | 'team2'>) {
		const first = match.team1.some(isPlayer);
		const partners = (first ? match.team1 : match.team2)
			.filter((p) => !isPlayer(p))
			.map((p) => p.name);
		const opponents = (first ? match.team2 : match.team1).map((p) => p.name);
		return [
			partners.length ? 'With ' + partners.join(' / ') : '',
			'Against ' + opponents.join(' / ')
		]
			.filter(Boolean)
			.join(' · ');
	}
	if (state.completedAt) return { now: 'Tournament finished' };
	if (state.format === 'bracket') {
		const matches =
			state.bracket?.matches.filter((m) =>
				[m.team1Id, m.team2Id].some((p) => p != null && String(p) === id)
			) ?? [];
		const match = matches.find((m) => !m.completed);
		if (match) {
			const opponent = String(match.team1Id) === id ? match.team2Name : match.team1Name;
			return {
				now: 'Round ' + match.round,
				detail: opponent ? 'Against ' + opponent : 'Waiting for your opponent'
			};
		}
		const last = matches.at(-1);
		return {
			now: last?.completed
				? String(last.winnerId) === id
					? 'Bracket won'
					: 'Eliminated'
				: 'Waiting for the draw'
		};
	}
	const formatCourt = (courtNum: number, division?: string) => {
		const court = getCourtDisplayName(state as any, courtNum, division);
		return `${state.courtFormat === 'number' && /^\d+$/.test(court) ? 'Court ' : ''}${court}`;
	};
	if (state.format === 'winners-court') {
		for (const [pool, side] of Object.entries<WCSideState>(state.winnersCourt?.sides ?? {})) {
			const court = side.courts.find(includesPlayer);
			if (court)
				return {
					now: `Pool ${pool} · Round ${side.round} · ${formatCourt(court.id)}`,
					detail: matchup(court)
				};
			if (side.queue.some(isPlayer))
				return {
					now: `Resting · Pool ${pool} · Round ${side.round}`,
					next: 'Your next court is assigned at rotation.'
				};
		}
		return { now: 'Waiting for a court' };
	}
	const active = state.schedule.at(-1);
	function assignment(round: Round) {
		const match = round.matches.find(includesPlayer);
		if (!match) return;
		return {
			title: `${round.name ?? 'Round ' + round.number} · ${formatCourt(match.court, match.team1[0]?.division)}`,
			detail: matchup(match)
		};
	}
	const current = active && !active.completed ? assignment(active) : undefined;
	const resting = active && !active.completed && active.byes?.some(isPlayer);
	const isPlayoff = active?.name === 'Semifinal' || active?.name === 'Final';
	let playoffByeStatus: string | undefined;
	if (resting && isPlayoff) {
		const playoffMatches = state.schedule
			.filter((r) => r.name === 'Semifinal' || r.name === 'Final')
			.flatMap((r) => r.matches)
			.filter(includesPlayer);
		const lostPlayoff = playoffMatches.some(
			(m) =>
				m.score1 != null &&
				m.score2 != null &&
				((m.team1.some(isPlayer) && m.score1 < m.score2) ||
					(m.team2.some(isPlayer) && m.score2 < m.score1))
		);
		const wonSemifinal = playoffMatches.some(
			(m) =>
				m.score1 != null &&
				m.score2 != null &&
				((m.team1.some(isPlayer) && m.score1 > m.score2) ||
					(m.team2.some(isPlayer) && m.score2 > m.score1))
		);
		playoffByeStatus = lostPlayoff
			? 'Eliminated'
			: wonSemifinal && active?.name === 'Semifinal'
				? 'Qualified for Final'
				: 'Not in playoffs';
	}
	const future = (state.allRounds ?? []).slice(state.schedule.length);
	let next;
	for (const round of future) {
		next = assignment(round);
		if (next) break;
	}
	return {
		now:
			current?.title ??
			(resting
				? (playoffByeStatus ?? `Resting · Round ${active.number}`)
				: active?.completed
					? `Round ${active.number} finished`
					: 'Waiting for a match'),
		detail: current?.detail,
		nextMatch: next,
		next:
			!next && (state.format === 'mexicano' || state.format === 'teamMexicano')
				? 'Your next matchup appears after this round.'
				: undefined
	};
}
