import { CloudService } from './cloud';
import { StorageService } from '$lib/shared/storage';

const SESSION_LINKS_KEY = 'tournament-cloud-links';

export interface TournamentCloudLink {
	sessionId: string;
	shareCode: string;
	editToken?: string;
	updatedAt: string;
}

type SessionLinkMap = Record<string, TournamentCloudLink>;

function readLinks(): SessionLinkMap {
	return StorageService.getItem<SessionLinkMap>(SESSION_LINKS_KEY, {}) || {};
}

// The published client saved the API response under the tournament name and __active.
export async function recoverLegacyCloudLink(
	name: string,
	startedAt: number | null
): Promise<TournamentCloudLink | null> {
	if (!startedAt) return null;
	const links =
		StorageService.getItem<Record<string, { id?: string } & Partial<TournamentCloudLink>>>(
			SESSION_LINKS_KEY,
			{}
		) || {};
	const checked = new Set<string>();
	let networkError: unknown = null;
	for (const link of [links[name.trim()], links.__active, ...Object.values(links)]) {
		if (!link?.id || !link.shareCode || !link.editToken || checked.has(link.id)) continue;
		checked.add(link.id);
		try {
			if (await CloudService.matchesLegacySession(link.shareCode, link.id, startedAt)) {
				return {
					sessionId: link.id,
					shareCode: link.shareCode,
					editToken: link.editToken,
					updatedAt: link.updatedAt || ''
				};
			}
		} catch (error) {
			networkError ??= error;
			continue;
		}
	}
	if (networkError) throw networkError;
	return null;
}

export function getTournamentCloudLink(tournamentId: string): TournamentCloudLink | null {
	const links = readLinks();
	return links[tournamentId]?.sessionId ? links[tournamentId] : null;
}

export function saveTournamentCloudLink(tournamentId: string, link: TournamentCloudLink): void {
	const links = readLinks();
	if (tournamentId) links[tournamentId] = link;
	StorageService.setItem(SESSION_LINKS_KEY, links);
}
