import type { Player, Round, Match } from '$lib/stores/tournament.svelte';
import { orderRounds, packMatches, type IndexedMatch } from './americanoCore';

/** Move playable fixtures forward for one round; repack deferred fixtures cleanly. */
export function scheduleAfterRest(
	rounds: Round[],
	next: number,
	players: Player[],
	courts: number,
	resting: (string | number)[]
): Round[] | null {
	const unavailable = new Set(resting.map(String));
	const chosen = new Set<Match>();
	for (const round of rounds.slice(next)) {
		for (const match of round.matches) {
			const participants = [...match.team1, ...match.team2];
			if (participants.some((p) => unavailable.has(String(p.id)))) continue;
			chosen.add(match);
			for (const p of participants) unavailable.add(String(p.id));
			if (chosen.size === courts) break;
		}
		if (chosen.size === courts) break;
	}
	if (!chosen.size) return null;

	const remainingMatches = rounds
		.slice(next)
		.flatMap((round) => round.matches.filter((match) => !chosen.has(match)));

	const indexById = new Map<string, number>();
	for (const p of players) {
		const id = String(p.id);
		if (!indexById.has(id)) indexById.set(id, indexById.size);
	}
	const getIndex = (id: string | number) => {
		const key = String(id);
		let idx = indexById.get(key);
		if (idx === undefined) {
			idx = indexById.size;
			indexById.set(key, idx);
		}
		return idx;
	};

	const indexedToMatch = new Map<IndexedMatch, Match>();
	const indexedRemaining: IndexedMatch[] = remainingMatches.map((match) => {
		const indexed: IndexedMatch = [
			match.team1.map((p) => getIndex(p.id)),
			match.team2.map((p) => getIndex(p.id))
		];
		indexedToMatch.set(indexed, match);
		return indexed;
	});

	const repackedRemaining =
		indexedRemaining.length > 0
			? orderRounds(packMatches(indexedRemaining, courts), indexById.size).map((round) =>
					round.map((indexed) => indexedToMatch.get(indexed)!)
				)
			: [];

	const pending = [[...chosen], ...repackedRemaining].filter((matches) => matches.length);
	return [
		...rounds.slice(0, next),
		...pending.map((matches, index) => {
			const playing = new Set(
				matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => String(p.id)))
			);
			return {
				number: next + index + 1,
				matches: matches.map((m, i) => ({ ...m, court: i + 1 })),
				byes: players.filter((p) => !playing.has(String(p.id)))
			};
		})
	];
}
