import { expect, test, type Page } from '@playwright/test';

async function openSavedTournament(
	page: Page,
	format: 'americano' | 'team',
	scoringMode: 'total' | 'time' | 'race' = 'total',
	damaged = false
) {
	await page.goto('/tournament/generator');
	await page.evaluate(
		({ format, scoringMode, damaged }) => {
			const players = Array.from({ length: format === 'americano' ? 8 : 4 }, (_, i) => ({
				id: `p${i + 1}`,
				name: `Player ${i + 1}`
			}));
			const size = format === 'americano' ? 2 : 1;
			const homeScore = scoringMode === 'race' ? 24 : 14;
			const matches = [0, 1].map((court) => ({
				court: court + 1,
				team1: players.slice(court * size * 2, court * size * 2 + size),
				team2: players.slice(court * size * 2 + size, (court + 1) * size * 2),
				...(damaged ? {} : { score1: homeScore, score2: 10 })
			}));
			const first = { number: 1, completed: true, matches, byes: [] };
			const next = {
				number: 2,
				matches: matches.map(({ court, team1, team2 }) => ({
					court,
					team1,
					team2
				})),
				byes: []
			};
			localStorage.setItem(
				'tournament-state',
				JSON.stringify({
					format,
					scoringMode,
					pointsPerMatch: 24,
					players,
					courts: 2,
					tournamentId: 'score-edit-test',
					tournamentName: 'Score corrections',
					isLocked: true,
					completedAt: null,
					currentRound: 2,
					hideLeaderboard: false,
					allowPlayerReports: false,
					sessionStartedAt: Date.now(),
					roundStartedAt: Date.now(),
					schedule: [first, next],
					allRounds: [first, next],
					leaderboard: players.map((player, index) => ({
						...player,
						played: damaged ? 0 : 1,
						points: damaged ? 0 : index % (size * 2) < size ? homeScore : 10,
						pointsLost: damaged ? 0 : index % (size * 2) < size ? 10 : homeScore,
						wins: damaged ? 0 : Number(index % (size * 2) < size),
						losses: damaged ? 0 : Number(index % (size * 2) >= size),
						draws: 0,
						matchPoints: 0,
						byeCount: 0,
						playedWith: [],
						playedAgainst: []
					}))
				})
			);
		},
		{ format, scoringMode, damaged }
	);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Round 1', exact: true }).click();
}

async function savedFirstScore(page: Page) {
	return page.evaluate(
		() => JSON.parse(localStorage.getItem('tournament-state')!).schedule[0].matches[0].score1
	);
}

async function finish(page: Page) {
	await page.getByRole('button', { name: 'Finish tournament', exact: true }).click();
	await page.getByRole('button', { name: 'Finish & Celebrate', exact: true }).click();
}

for (const format of ['americano', 'team'] as const) {
	for (const scoringMode of ['total', 'time', 'race'] as const) {
		test(`${format} ${scoringMode}: abandoned corrections preserve saved scores and valid corrections survive reload`, async ({
			page
		}) => {
			await openSavedTournament(page, format, scoringMode);
			const originalScore = scoringMode === 'race' ? 24 : 14;
			const match = page.locator('#score-0-0');
			await match.getByRole('button', { name: 'Edit Result', exact: true }).click();
			const home = match.getByRole('textbox', { name: /team 1 score/ });
			await home.fill('');
			await expect(home).toHaveValue('');
			expect(await savedFirstScore(page)).toBe(originalScore);
			await page.getByRole('button', { name: 'Round 2', exact: true }).click();
			await page.getByRole('button', { name: 'Round 1', exact: true }).click();
			await expect(match.locator('.final-score').first()).toHaveText(String(originalScore));
			await match.getByRole('button', { name: 'Edit Result', exact: true }).click();
			await home.fill('');
			await page.reload();
			await page.getByRole('button', { name: 'Round 1', exact: true }).click();
			await expect(match.locator('.final-score').first()).toHaveText(String(originalScore));
			await match.getByRole('button', { name: 'Edit Result', exact: true }).click();
			await home.fill('');
			await page.getByRole('button', { name: 'Undo last action', exact: true }).click();
			await expect(home).toHaveCount(0);
			await expect(match.locator('.final-score').first()).toHaveText(String(originalScore));
			await match.getByRole('button', { name: 'Edit Result', exact: true }).click();
			await home.fill('20');
			const away = match.getByRole('textbox', { name: /team 2 score/ });
			if (scoringMode === 'time') await away.fill('4');
			if (scoringMode === 'race') {
				await away.fill('');
				await home.focus();
				await home.press('Tab');
				await expect(away).toHaveValue('24');
			}
			expect(await savedFirstScore(page)).toBe(originalScore);
			await match.getByRole('button', { name: 'Done editing', exact: true }).click();
			expect(await savedFirstScore(page)).toBe(20);
			await page.reload();
			await page.getByRole('button', { name: 'Round 1', exact: true }).click();
			await expect(match.locator('.final-score').first()).toHaveText('20');
		});
	}

	test(`${format}: damaged saved results block finishing and can be repaired one match at a time`, async ({
		page
	}) => {
		await openSavedTournament(page, format, 'total', true);
		await finish(page);
		await expect(page.getByText(/Check the scores for round 1/)).toBeVisible();
		expect(await page.evaluate(() => localStorage.getItem('padel_history_v1'))).toBeNull();
		for (const index of [0, 1]) {
			const match = page.locator(`#score-0-${index}`);
			await match.getByRole('button', { name: 'Edit Result', exact: true }).click();
			await match.getByRole('textbox', { name: /team 1 score/ }).fill('12');
			await match.getByRole('button', { name: 'Done editing', exact: true }).click();
		}
		await finish(page);
		await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
		const saved = await page.evaluate(
			() => JSON.parse(localStorage.getItem('padel_history_v1')!)[0]
		);
		expect(
			saved.data.leaderboard.every(
				(p: { played: number; points: number }) => p.played === 1 && p.points === 12
			)
		).toBe(true);
	});
}

for (const correction of ['league', 'semifinal'] as const) {
	test(`Division: ${correction} correction can advance to and play the final with the correct teams`, async ({
		page
	}) => {
		await page.goto('/tournament/division');
		await expect(page.locator('div[aria-busy]').first()).toHaveAttribute('aria-busy', 'false');
		await page.evaluate(() => {
			const players = Array.from({ length: 4 }, (_, index) => ({
				id: `team-${index + 1}`,
				name: `Team ${index + 1}`,
				divisionId: 'A',
				division: 'A'
			}));
			const match = (court: number, first: number, second: number) => ({
				court,
				team1: [players[first]],
				team2: [players[second]],
				score1: 14,
				score2: 10
			});
			const league = [
				{ number: 1, completed: true, matches: [match(1, 0, 3), match(2, 1, 2)] },
				{ number: 2, completed: true, matches: [match(1, 0, 2), match(2, 1, 3)] },
				{ number: 3, completed: true, matches: [match(1, 0, 1), match(2, 2, 3)] }
			];
			const schedule = [
				...league,
				{
					number: 4,
					name: 'Semifinal',
					completed: true,
					matches: [match(1, 0, 3), match(2, 1, 2)]
				},
				{ number: 5, name: 'Final', completed: true, matches: [match(1, 0, 1)] }
			];
			localStorage.setItem(
				'tournament-state-division',
				JSON.stringify({
					format: 'division',
					players,
					courts: 2,
					divisionCourts: 2,
					divisions: [{ id: 'A', name: 'A', courts: 2, order: 0 }],
					scoringMode: 'total',
					pointsPerMatch: 24,
					isLocked: true,
					completedAt: null,
					allowPlayerReports: false,
					hideLeaderboard: false,
					tournamentId: 'division-correction-test',
					currentRound: schedule.length,
					schedule,
					allRounds: league,
					leaderboard: players.map((player, index) => ({
						...player,
						played: 3,
						points: 42 - index * 4,
						pointsLost: 30 + index * 4,
						wins: 3 - index,
						losses: index,
						draws: 0,
						matchPoints: (3 - index) * 3,
						playedWith: [],
						playedAgainst: [],
						byeCount: 0
					}))
				})
			);
		});
		await page.reload();
		await page
			.getByRole('button', { name: correction === 'league' ? 'Round 1' : 'Semifinal', exact: true })
			.click();
		const correctedIndex = correction === 'league' ? 0 : 3;
		const edited = page.locator(`#score-${correctedIndex}-0`);
		await edited.getByRole('button', { name: 'Edit Result', exact: true }).click();
		await edited
			.getByRole('textbox', { name: /team 1 score/ })
			.fill(correction === 'league' ? '0' : '4');
		await edited.getByRole('button', { name: 'Done editing', exact: true }).click();
		await expect(
			page.getByRole('heading', {
				name: correction === 'league' ? 'Round 3' : 'Semifinal',
				exact: true
			})
		).toBeVisible();
		await expect(page.locator('#finish-round')).toBeVisible();
		await page.locator('#finish-round').click();
		if (correction === 'league') {
			await expect(page.getByRole('heading', { name: 'Semifinal', exact: true })).toBeVisible();
			await expect(page.locator('#score-3-0')).toContainText('Team 2');
			await expect(page.locator('#score-3-0')).toContainText('Team 3');
			await expect(page.locator('#score-3-1')).toContainText('Team 1');
			await expect(page.locator('#score-3-1')).toContainText('Team 4');
			for (const field of await page.getByRole('textbox', { name: /team 1 score/ }).all())
				await field.fill('14');
			await page.locator('#finish-round').click();
		}
		await expect(page.getByRole('heading', { name: 'Final', exact: true })).toBeVisible();
		const saved = await page.evaluate(() =>
			JSON.parse(localStorage.getItem('tournament-state-division')!)
		);
		const final = saved.schedule.at(-1).matches[0];
		expect([final.team1[0].id, final.team2[0].id]).toEqual(
			correction === 'league' ? ['team-2', 'team-1'] : ['team-4', 'team-2']
		);
		expect(saved.leaderboard.every((player: { played: number }) => player.played === 3)).toBe(true);
		await page.getByRole('textbox', { name: /team 1 score/ }).fill('15');
		await page.locator('#finish-round').click();
		await finish(page);
		await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
		const history = await page.evaluate(
			() => JSON.parse(localStorage.getItem('padel_history_v1')!)[0]
		);
		expect(history.data.schedule.at(-1).matches[0].score1).toBe(15);
		expect(history.summary.winner).toBe(correction === 'league' ? 'Team 2' : 'Team 4');
	});
}
