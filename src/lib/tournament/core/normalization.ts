import { resolveBracketByes, type BracketMatch } from '../bracket/bracketGeneration';
import { createId } from '../../shared/utils';
import type { TournamentState, DivisionConfig } from './state';

export function repairSavedDraw(state: {
	format?: string;
	bracket?: {
		teams: { id: string | number; name: string }[];
		matches: BracketMatch[];
		isDualBracket?: boolean;
	} | null;
}) {
	const draw = state.bracket;
	if (
		state.format === 'bracket' &&
		draw &&
		!draw.isDualBracket &&
		Array.isArray(draw.matches) &&
		Array.isArray(draw.teams)
	) {
		draw.matches = resolveBracketByes(draw).matches;
	}
}

/**
 * Normalizes the tournament state, specifically focusing on division mode migrations.
 * This function MUST be idempotent. It should be safe to call multiple times without
 * creating duplicate divisions or assigning new IDs if the mapping already exists.
 *
 * Rules:
 * 1. Ensure `divisions` array exists and has at least one division.
 * 2. Scan legacy `player.division` labels and map to stable `DivisionConfig` objects.
 * 3. Assign `player.divisionId`.
 * 4. Fallback: Unknown or empty legacy labels map to a default division.
 * 5. Re-sort and re-index `order` property deterministically (0..n-1).
 */
export function normalizeTournamentState(state: TournamentState): TournamentState {
	repairSavedDraw(state);
	// We only care if we are currently in division format, or if we have divisions that need normalizing
	// Let's normalize regardless of format so that if they switch, the divisions are sound.

	const rawDivisions = Array.isArray(state.divisions) ? state.divisions : [];
	state.divisions = rawDivisions
		.filter((d): d is DivisionConfig => Boolean(d && typeof d === 'object' && typeof d.name === 'string'))
		.map((d, index) => ({
			...d,
			id: typeof d.id === 'string' && d.id.trim() ? d.id : createId(),
			name: d.name.replace(/^Division\s+/i, '').trim() || 'A',
			courts:
				Number.isFinite(Number(d.courts)) && Number(d.courts) >= 1
					? Math.floor(Number(d.courts))
					: state.divisionCourts || 2,
			order: typeof d.order === 'number' && Number.isFinite(d.order) ? d.order : index
		}));

	// To maintain id-stability, first populate a map of known divisions
	const knownDivisionIds = new Set<string>();
	const knownDivisionNames = new Map<string, DivisionConfig>();

	state.divisions.forEach((d) => {
		knownDivisionIds.add(d.id);
		knownDivisionNames.set(d.name.toLowerCase(), d);
	});

	let nextOrder =
		state.divisions.length > 0 ? Math.max(...state.divisions.map((d) => d.order ?? 0)) + 1 : 0;

	// Function to get or create a division matching a name
	const getOrCreateDivision = (name: string): DivisionConfig => {
		const cleanName = name.replace(/^Division\s+/i, '').trim() || 'A';
		const lowerName = cleanName.toLowerCase();
		let div = knownDivisionNames.get(lowerName);
		if (!div) {
			div = {
				id: createId(),
				name: cleanName,
				courts: state.divisionCourts || 2,
				order: nextOrder++
			};
			state.divisions!.push(div);
			knownDivisionNames.set(lowerName, div);
			knownDivisionIds.add(div.id);
		}
		return div;
	};

	// Get or Create default division named "A" for empty/unknown labels
	const getDefaultDivision = (): DivisionConfig => {
		return getOrCreateDivision('A');
	};

	if (Array.isArray(state.players)) {
		state.players = state.players.filter(
			(p) => Boolean(p && typeof p === 'object' && typeof p.name === 'string')
		);
		state.players.forEach((p) => {
			// If player already has a valid divisionId, they are normalized
			if (typeof p.divisionId === 'string' && knownDivisionIds.has(p.divisionId)) {
				// Even if ID is valid, ensure the display string is in sync with the config name
				const div = state.divisions.find((d) => d.id === p.divisionId);
				if (div) p.division = div.name;
				return;
			}

			// Read legacy label
			const legacyLabel = (typeof p.division === 'string' ? p.division : '').trim();

			let targetDivision: DivisionConfig;

			if (!legacyLabel) {
				// Fallback for empty label
				targetDivision = getDefaultDivision();
			} else {
				// Fallback for non-standard label: create a division with that exact name
				targetDivision = getOrCreateDivision(legacyLabel);
			}

			p.divisionId = targetDivision.id;
			p.division = targetDivision.name; // Keep display cache in sync
		});
	} else {
		state.players = [];
	}

	// Invariant 1: Ensure at least one division exists
	if (state.divisions.length === 0) {
		getDefaultDivision();
	}

	// Invariant 2: Ensure order is deterministic (0..n-1)
	state.divisions.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
	state.divisions.forEach((div, index) => {
		div.order = index;
	});

	const existingCourtNames =
		state.divisionCourtNames &&
		typeof state.divisionCourtNames === 'object' &&
		!Array.isArray(state.divisionCourtNames)
			? state.divisionCourtNames
			: {};
	state.divisionCourtNames = Object.fromEntries(
		state.divisions.map((div) => [
			div.id,
			Array.from({ length: Math.max(1, div.courts || 1) }, (_, index) => {
				const value = existingCourtNames[div.id]?.[index] ?? existingCourtNames[div.name]?.[index];
				return typeof value === 'string' ? value : '';
			})
		])
	);

	return state;
}
