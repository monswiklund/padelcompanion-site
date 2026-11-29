import type { Player, Round, Match } from '$lib/stores/tournament.svelte';

/** Move playable fixtures forward for one round; retain every deferred fixture. */
export function scheduleAfterRest(
	rounds: Round[],
	next: number,
	players: Player[],
	courts: number,
	resting: string[]
): Round[] | null {
	const unavailable = new Set(resting);
	const chosen = new Set<Match>();
	for (const round of rounds.slice(next)) {
		for (const match of round.matches) {
			const participants = [...match.team1, ...match.team2];
			if (participants.some((p) => unavailable.has(p.id))) continue;
			chosen.add(match);
			for (const p of participants) unavailable.add(p.id);
			if (chosen.size === courts) break;
		}
		if (chosen.size === courts) break;
	}
	if (!chosen.size) return null;
	const pending = [
		[...chosen],
		...rounds.slice(next).map((round) => round.matches.filter((match) => !chosen.has(match)))
	].filter((matches) => matches.length);
	return [
		...rounds.slice(0, next),
		...pending.map((matches, index) => {
			const playing = new Set(matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id)));
			return {
				number: next + index + 1,
				matches: matches.map((m, i) => ({ ...m, court: i + 1 })),
				byes: players.filter((p) => !playing.has(p.id))
			};
		})
	];
}
