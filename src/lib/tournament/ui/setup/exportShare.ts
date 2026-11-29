import { rankedStandings, standingMetric } from '../../scoring/playerStats';
import type { TournamentState } from '../../core/state';
import { getCourtDisplayName } from '../../courtNames';
import { getRoundName } from '../../bracket/bracketGeneration';
import {
	createTournamentSnapshot,
	parseTournamentSnapshot,
	restoreTournamentStateFromSnapshot
} from '../../sync/snapshot';

/**
 * Export tournament data as JSON.
 */
export function exportTournamentData(
	state: TournamentState | Partial<TournamentState>
): string {
	return JSON.stringify(createTournamentSnapshot(state as TournamentState), null, 2);
}

export function importTournamentData(data: string) {
	const snapshot = parseTournamentSnapshot(data);
	return restoreTournamentStateFromSnapshot(snapshot);
}

/**
 * Download tournament data as a file.
 */
export function downloadTournamentData(
	filename?: string,
	state?: TournamentState | Partial<TournamentState>
): void {
	const data = exportTournamentData(state ?? {});
	const blob = new Blob([data], { type: 'application/json' });
	const url = URL.createObjectURL(blob);

	const a = document.createElement('a');
	a.href = url;
	a.download = filename || `tournament-${Date.now()}.json`;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);
}

function escapeHtml(value: unknown): string {
	return String(value ?? '')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

function formatTeam(players: Array<{ name: string }>): string {
	return players.map((player) => player.name).join(' / ');
}

function mergeScheduleRounds(sourceState: Partial<TournamentState>): any[] {
	const schedule = Array.isArray(sourceState.schedule) ? sourceState.schedule : [];
	const allRounds = Array.isArray(sourceState.allRounds) ? sourceState.allRounds : null;

	if (!allRounds || allRounds.length === 0) {
		return schedule;
	}

	const playedByNumber = new Map<number, any>();
	for (const round of schedule) {
		if (!round?.name && round?.number != null) {
			playedByNumber.set(round.number, round);
		}
	}

	const mergedLeague = allRounds.map(
		(round: any, idx: number) => playedByNumber.get(round.number) ?? schedule[idx] ?? round
	);
	const knownNumbers = new Set(allRounds.map((round: any) => round.number));
	const extraRounds = schedule.filter(
		(round: any) => Boolean(round?.name) || !knownNumbers.has(round?.number)
	);

	return [...mergedLeague, ...extraRounds];
}

function buildWinnersCourtPrintBody(sourceState: Partial<TournamentState>): string {
	const sides = Object.entries(sourceState.winnersCourt?.sides || {});
	if (!sides.length) return '<p>No Winners Court rounds generated.</p>';

	return sides
		.map(([sideId, sideState]: [string, any]) => {
			const poolHeading = sides.length > 1 ? `<h2>Pool ${escapeHtml(sideId)}</h2>` : '';
			const rounds = [
				...(sideState.history || []).map((entry: any) => ({
					round: entry.round,
					courts: entry.courts || [],
					queue: [] as any[],
					isCurrent: false
				})),
				{
					round: sideState.round,
					courts: sideState.courts || [],
					queue: sideState.queue || [],
					isCurrent: true
				}
			];

			const roundSections = rounds
				.map((r) => {
					const courtRows = r.courts
						.map((court: any) => {
							const courtName = getCourtDisplayName(sourceState as any, court.id);
							const winnerLabel =
								court.winner === 1
									? formatTeam(court.team1 || [])
									: court.winner === 2
										? formatTeam(court.team2 || [])
										: 'Pending';
							return `
								<tr>
									<td>${escapeHtml(courtName)}</td>
									<td>${escapeHtml(formatTeam(court.team1 || []))}</td>
									<td>${escapeHtml(winnerLabel)}</td>
									<td>${escapeHtml(formatTeam(court.team2 || []))}</td>
								</tr>`;
						})
						.join('');
					const queueNote =
						r.isCurrent && r.queue.length
							? `<p class="meta">Resting queue: ${escapeHtml(r.queue.map((p: any) => p.name).join(', '))}</p>`
							: '';
					return `
						<section>
							<h3>Round ${escapeHtml(r.round)}${r.isCurrent ? ' (Current)' : ''}</h3>
							<table>
								<thead>
									<tr><th>Court</th><th>Team 1</th><th>Winner</th><th>Team 2</th></tr>
								</thead>
								<tbody>${courtRows}</tbody>
							</table>
							${queueNote}
						</section>`;
				})
				.join('');

			return `${poolHeading}${roundSections}`;
		})
		.join('');
}

function renderBracketRoundMatches(
	sectionTitle: string,
	matches: any[],
	totalRounds: number,
	teams: any[]
): string {
	const byRound = new Map<number, any[]>();
	for (const match of matches) {
		const list = byRound.get(match.round) ?? [];
		list.push(match);
		byRound.set(match.round, list);
	}
	const roundNums = [...byRound.keys()].sort((a, b) => a - b);
	const body = roundNums
		.map((roundNum) => {
			const rows = (byRound.get(roundNum) || [])
				.map((match: any) => {
					const t1 = match.team1Name || match.team1?.name || 'TBD';
					const t2 = match.team2Name || match.team2?.name || 'TBD';
					const score =
						match.score1 == null || match.score2 == null
							? match.isBye
								? 'BYE'
								: 'vs'
							: `${escapeHtml(match.score1)} - ${escapeHtml(match.score2)}`;
					const winnerId = match.winnerId ?? match.winner?.id;
					const winnerName =
						match.winner?.name ||
						teams.find((t: any) => String(t.id) === String(winnerId))?.name ||
						'';
					return `
						<tr>
							<td>${escapeHtml(getRoundName(roundNum, totalRounds))}</td>
							<td>${escapeHtml(t1)}</td>
							<td>${score}</td>
							<td>${escapeHtml(t2)}</td>
							<td>${escapeHtml(winnerName)}</td>
						</tr>`;
				})
				.join('');
			return rows;
		})
		.join('');

	if (!body) return '';
	return `
		<section>
			<h2>${escapeHtml(sectionTitle)}</h2>
			<table>
				<thead>
					<tr><th>Round</th><th>Team 1</th><th>Score</th><th>Team 2</th><th>Winner</th></tr>
				</thead>
				<tbody>${body}</tbody>
			</table>
		</section>`;
}

function buildBracketPrintBody(sourceState: Partial<TournamentState>): string {
	const bracket: any = sourceState.bracket;
	if (!bracket) return '<p>No bracket generated.</p>';
	const teams = bracket.teams || [];

	if (bracket.isDualBracket) {
		const partA = renderBracketRoundMatches(
			'Pool A Bracket',
			bracket.matchesA || [],
			bracket.numRoundsA || 1,
			bracket.teamsA || teams
		);
		const partB = renderBracketRoundMatches(
			'Pool B Bracket',
			bracket.matchesB || [],
			bracket.numRoundsB || 1,
			bracket.teamsB || teams
		);
		const gf = bracket.grandFinal
			? renderBracketRoundMatches('Grand Final', [bracket.grandFinal], 1, teams)
			: '';
		return `${partA}${partB}${gf}` || '<p>No bracket matches.</p>';
	}

	if (bracket.isDoubleElimination) {
		const winners = renderBracketRoundMatches(
			'Winners Bracket',
			bracket.winnersMatches || [],
			Math.max(...(bracket.winnersMatches || []).map((m: any) => m.round), 1),
			teams
		);
		const losers = renderBracketRoundMatches(
			'Losers Bracket',
			bracket.losersMatches || [],
			Math.max(...(bracket.losersMatches || []).map((m: any) => m.round), 1),
			teams
		);
		const gf = bracket.grandFinal
			? renderBracketRoundMatches('Grand Final', [bracket.grandFinal], 1, teams)
			: '';
		return `${winners}${losers}${gf}` || '<p>No bracket matches.</p>';
	}

	return (
		renderBracketRoundMatches(
			'Knockout Bracket',
			bracket.matches || [],
			bracket.numRounds || Math.max(...(bracket.matches || []).map((m: any) => m.round), 1),
			teams
		) || '<p>No bracket matches.</p>'
	);
}

export function buildSchedulePrintHtml(
	state: TournamentState | Partial<TournamentState>
): string {
	const sourceState = state as TournamentState;
	const title = sourceState.tournamentName || 'Tournament schedule';
	const generatedAt = new Date().toLocaleString();

	let bodyHtml: string;
	if (sourceState.format === 'winners-court') {
		bodyHtml = buildWinnersCourtPrintBody(sourceState);
	} else if (sourceState.format === 'bracket') {
		bodyHtml = buildBracketPrintBody(sourceState);
	} else {
		const rounds = mergeScheduleRounds(sourceState);
		bodyHtml =
			rounds
				.map((round: any) => {
					const matches = (round.matches || [])
						.map((match: any) => {
							const firstEntrant = match.team1?.[0] ?? match.team2?.[0];
							const divisionId =
								sourceState.format === 'division'
									? (firstEntrant?.divisionId ??
										firstEntrant?.division ??
										sourceState.players?.find((p: any) => p.id === firstEntrant?.id)?.divisionId)
									: undefined;
							const courtLabel = getCourtDisplayName(sourceState as any, match.court, divisionId);
							return `
								<tr>
									<td>${escapeHtml(courtLabel)}</td>
									<td>${escapeHtml(formatTeam(match.team1 || []))}</td>
									<td>${match.score1 == null || match.score2 == null ? 'vs' : `${escapeHtml(match.score1)} - ${escapeHtml(match.score2)}`}</td>
									<td>${escapeHtml(formatTeam(match.team2 || []))}</td>
								</tr>`;
						})
						.join('');
					const byeLine =
						Array.isArray(round.byes) && round.byes.length > 0 && !round.name
							? `<p class="meta">Resting: ${escapeHtml(round.byes.map((p: any) => p.name).join(', '))}</p>`
							: '';

					return `
						<section>
							<h2>${escapeHtml(round.name || `Round ${round.number}`)}</h2>
							<table>
								<thead>
									<tr><th>Court</th><th>Team 1</th><th>Score</th><th>Team 2</th></tr>
								</thead>
								<tbody>${matches}</tbody>
							</table>
							${byeLine}
						</section>`;
				})
				.join('') || '<p>No schedule generated.</p>';
	}

	return `<!doctype html>
		<html>
			<head>
				<meta charset="utf-8" />
				<title>${escapeHtml(title)}</title>
				<style>
					body { font-family: system-ui, sans-serif; color: #111; margin: 32px; }
					header { margin-bottom: 28px; }
					h1 { margin: 0 0 6px; font-size: 28px; }
					p { margin: 0; color: #555; }
					p.meta { margin-top: 8px; font-size: 12px; color: #555; }
					section { break-inside: avoid; margin: 0 0 24px; }
					h2 { font-size: 18px; margin: 0 0 10px; }
					h3 { font-size: 15px; margin: 0 0 8px; }
					table { width: 100%; border-collapse: collapse; font-size: 12px; }
					th, td { border: 1px solid #ddd; padding: 8px; text-align: left; vertical-align: top; }
					th { background: #f5f5f5; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
					td:nth-child(1), td:nth-child(3) { width: 88px; text-align: center; white-space: nowrap; }
				</style>
			</head>
			<body>
				<header>
					<h1>${escapeHtml(title)}</h1>
					<p>${escapeHtml(sourceState.format || 'americano')} · ${escapeHtml(sourceState.players?.length || 0)} players · Generated ${escapeHtml(generatedAt)}</p>
				</header>
				${bodyHtml}
			</body>
		</html>`;
}

export function printTournamentSchedule(
	state: TournamentState | Partial<TournamentState>
): boolean {
	if (typeof window === 'undefined') return false;
	const popup = window.open('', '_blank');
	if (!popup) return false;

	popup.document.open();
	popup.document.write(buildSchedulePrintHtml(state));
	popup.document.close();
	popup.focus();
	popup.print();
	return true;
}

/**
 * Share tournament data via Web Share API.
 */
export async function shareTournamentData(
	state: Pick<TournamentState, 'tournamentName' | 'format' | 'players'>
): Promise<boolean> {
	if (typeof navigator === 'undefined' || !navigator.share) {
		return false;
	}

	try {
		await navigator.share({
			title: state.tournamentName || 'Tournament Results',
			text: `Tournament: ${state.format}\nPlayers: ${state.players.length}`
		});
		return true;
	} catch {
		return false;
	}
}

/**
 * Copy leaderboard to clipboard.
 */
export async function copyLeaderboardToClipboard(
	state: Pick<
		TournamentState,
		| 'leaderboard'
		| 'tournamentName'
		| 'format'
		| 'rankingCriteria'
		| 'hideLeaderboard'
		| 'tiebreaker'
	>
): Promise<boolean> {
	const lines = rankedStandings(state).map((p) =>
		state.hideLeaderboard
			? p.name
			: `${state.format === 'division' ? (p.division || 'A') + ' · ' : ''}${p.currentRank}. ${p.name}: ${standingMetric(p, state.format === 'division' ? 'matchPoints' : state.rankingCriteria)}`
	);

	const text = `${state.tournamentName || 'Tournament'}\n${'='.repeat(20)}\n${lines.join('\n')}`;

	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}
