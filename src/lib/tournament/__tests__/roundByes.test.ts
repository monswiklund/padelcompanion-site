import { describe, expect, it } from 'vitest';
import { compactRoundByes, expandRoundByes } from '../sync/roundByes';
import { generateAmericanoSchedule, generateTeamSchedule } from '../scoring/americanoCore';

const players = Array.from({ length: 9 }, (_, id) => ({
	id,
	name: `Player ${id}`,
	details: { label: 'at draw time' }
}));

describe('compact round byes', () => {
	it.each([
		['americano', generateAmericanoSchedule],
		['team', generateTeamSchedule]
	] as const)(
		'round-trips %s rest lists, order and round metadata without mutating its input',
		(format, generate) => {
			const allRounds = generate({ players, courts: 2 }).map((round) => ({
				...round,
				notes: 'Keep this round',
				qualifierChoices: [1, '2']
			}));
			const source = {
				format,
				players,
				allRounds,
				schedule: [allRounds[0]],
				originalAllRounds: structuredClone(allRounds)
			};
			const before = structuredClone(source);
			const compact = compactRoundByes(source);
			expect(compact).toHaveProperty('derivedRoundByes.version', 1);
			expect(compact.allRounds[0].byes).toBeUndefined();
			expect(expandRoundByes(compact)).toEqual(source);
			expect(source).toEqual(before);
		}
	);

	it('preserves explicit empty, missing, reordered and historically different rest records', () => {
		const roster = players.slice(0, 7);
		const rounds = generateTeamSchedule({ players: roster, courts: 2 });
		rounds[0].byes.reverse();
		rounds[1].byes[0] = { ...rounds[1].byes[0], name: 'Historical name' };
		rounds[2].byes = [];
		const missing = { ...rounds[3] };
		delete (missing as { byes?: unknown }).byes;
		rounds[3] = missing;
		const source = { format: 'team', players: roster, allRounds: rounds };
		const compact = compactRoundByes(source);
		for (let index = 0; index < 4; index++) expect(compact.allRounds[index]).toEqual(rounds[index]);
		expect(expandRoundByes(compact)).toEqual(source);
	});

	it('keeps restored rest records independent of later roster normalization', () => {
		const source = {
			format: 'americano',
			players: structuredClone(players),
			allRounds: generateAmericanoSchedule({ players, courts: 2 })
		};
		const restored = expandRoundByes(compactRoundByes(source));
		const bye = restored.allRounds[0].byes![0] as (typeof players)[number];
		const player = restored.players.find((p) => p.id === bye.id)!;
		player.name = 'Changed roster name';
		player.details.label = 'Changed roster metadata';
		expect(bye.name).not.toBe(player.name);
		expect(bye.details.label).toBe('at draw time');
	});

	it.each([
		{ version: 2, schedule: [], allRounds: [0], originalAllRounds: [] },
		{ version: 1, schedule: [], allRounds: [0, 0], originalAllRounds: [] },
		{ version: 1, schedule: [], allRounds: [-1], originalAllRounds: [] },
		{ version: 1, schedule: [], allRounds: [2], originalAllRounds: [] }
	])('rejects invalid compact round references', (derivedRoundByes) => {
		expect(() =>
			expandRoundByes(
				{ format: 'team', players, allRounds: [{ matches: [] }], derivedRoundByes },
				false
			)
		).toThrow('Invalid compact tournament snapshot');
	});

	it('bounds amplification before materializing any derived lists', () => {
		const state = {
			format: 'team',
			players: [{ id: 'p', name: 'x'.repeat(1_048_576) }],
			allRounds: Array.from({ length: 257 }, () => ({ matches: [] })),
			derivedRoundByes: {
				version: 1,
				schedule: [],
				allRounds: Array.from({ length: 257 }, (_, index) => index),
				originalAllRounds: []
			}
		};
		expect(JSON.stringify(state).length).toBeLessThan(2 * 1_048_576);
		expect(() => expandRoundByes(state, false)).toThrow(
			'Tournament snapshot expands beyond the supported size'
		);
		expect(() => expandRoundByes(state)).toThrow(
			'Tournament snapshot expands beyond the supported size'
		);
	});
});
