import { expect, test, type Page, type Request } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const pageErrors = new WeakMap<Page, string[]>();
const longName = 'Åsa-' + 'LångtSpelarnamn'.repeat(8) + ' 🎾';
async function snapshotRequestText(request: Request) {
	const bytes = request.postDataBuffer();
	if (!bytes) throw new Error('Missing tournament snapshot request body');
	const gzip = (await request.headerValue('content-encoding')) === 'gzip';
	return (gzip ? gunzipSync(bytes) : bytes).toString('utf8');
}
async function healthy(page: Page) {
	await expect
		.poll(() =>
			page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			)
		)
		.toBeLessThanOrEqual(2);
	const dialogs = await page.getByRole('dialog').evaluateAll((elements) =>
		elements.map((element) => {
			const { left, right } = element.getBoundingClientRect();
			return { left, right };
		})
	);
	for (const { left, right } of dialogs) {
		expect(left).toBeGreaterThanOrEqual(0);
		expect(right).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
	}
}
async function players(page: Page, names: string[]) {
	await page.getByRole('button', { name: /^2\. (Players|Teams)$/, exact: true }).click();
	await page.getByRole('button', { name: 'Import', exact: true }).click();
	await healthy(page);
	await page.getByRole('dialog').locator('textarea').fill(names.join('\n'));
	await page.getByRole('button', { name: 'START IMPORT', exact: true }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await healthy(page);
}
async function start(page: Page, label = 'Generate Match Schedule') {
	await page.getByRole('button', { name: label, exact: true }).click();
	await expect(page.getByRole('button', { name: 'Reset tournament', exact: true })).toBeVisible({
		timeout: 10000
	});
	await healthy(page);
}
async function scoreRound(page: Page, a = '14', b = '10') {
	const inputs = page.getByRole('textbox', { name: /team [12] score/ });
	const count = await inputs.count();
	expect(count).toBeGreaterThan(0);
	for (let i = 0; i < count; i++) {
		await inputs.nth(i).fill(i % 2 === 0 ? a : b);
		await inputs.nth(i).press('Escape');
	}
	await page.locator('#finish-round').click();
	await healthy(page);
}
async function finish(page: Page) {
	await page.getByRole('button', { name: 'Finish tournament', exact: true }).click();
	await healthy(page);
	await page.getByRole('button', { name: 'Finish & Celebrate', exact: true }).click();
	await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
	await page.reload();
	await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
	await healthy(page);
}

test.describe.configure({ mode: 'parallel' });

test.beforeEach(async ({ page }) => {
	const errors: string[] = [];
	pageErrors.set(page, errors);
	page.on('pageerror', (e) => errors.push(e.message));
	await page.setViewportSize({ width: 320, height: 740 });
});
test.afterEach(async ({ page }) => {
	expect(pageErrors.get(page)).toEqual([]);
});

for (const mode of ['Americano', 'Mexicano', 'Team Americano', 'Team Mexicano']) {
	test(`${mode}: mobile setup, score, next round, finish and history`, async ({ page }) => {
		test.setTimeout(60000);
		await page.goto('/tournament/generator');
		await page
			.getByRole('button', {
				name: mode.includes('Mexicano') ? 'Mexicano' : 'Americano',
				exact: true
			})
			.click();
		if (mode.startsWith('Team'))
			await page.getByRole('switch', { name: mode, exact: true }).check();
		await players(page, [longName, 'Bo', 'Cia', 'Dan']);
		await start(page);
		if (mode === 'Americano') {
			await page.getByRole('heading', { name: 'Round 1', exact: true }).scrollIntoViewIfNeeded();
			await page.screenshot({ path: '../../outputs/mobile-match-320.png' });
		}
		await scoreRound(page);
		await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
		await finish(page);
		await page.goto('/tournament/history');
		await expect(page.getByRole('button', { name: 'Restore', exact: true })).toBeVisible();
		const downloadPromise = page.waitForEvent('download');
		await page.getByTitle('Download JSON', { exact: true }).click();
		const download = await downloadPromise;
		const payload = JSON.parse(await readFile((await download.path())!, 'utf8'));
		expect(payload.metadata.status).toBe('completed');
		expect(payload.state.players).toHaveLength(4);
		expect(
			payload.state.schedule.filter((round: { completed?: boolean }) => round.completed)
		).toHaveLength(1);
		await page.getByRole('searchbox').fill('no such tournament');
		await expect(page.getByRole('button', { name: 'Restore', exact: true })).toHaveCount(0);
		await page.getByRole('searchbox').fill('');
		await page.getByRole('button', { name: 'Restore', exact: true }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click();
		await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
		await healthy(page);
	});
}

test('finishing counts the timed round once and keeps incomplete scores editable', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await page.getByRole('button', { name: /Total Points/ }).click();
	await page.getByRole('option', { name: 'Timed', exact: true }).click();
	await page
		.getByText('Duration (min)', { exact: true })
		.locator('../..')
		.getByRole('button', { name: '+' })
		.click();
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);

	const tryFinish = async () => {
		await page.getByRole('button', { name: 'Finish tournament', exact: true }).click();
		await page.getByRole('button', { name: 'Finish & Celebrate', exact: true }).click();
	};
	await tryFinish();
	await expect(
		page.getByText('Enter the scores for the first round before finishing the tournament.')
	).toBeVisible();
	const home = page.getByRole('textbox', { name: /team 1 score/ });
	const away = page.getByRole('textbox', { name: /team 2 score/ });
	await home.fill('15');
	await home.press('Escape');
	await tryFinish();
	await expect(page.getByText(/Check the scores for round 1/)).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('padel_history_v1'))).toBeNull();

	const picker = page.locator('details.score-choices');
	await picker.getByText('Pick a score', { exact: true }).click();
	await picker.getByRole('group').nth(1).getByRole('button', { name: '18', exact: true }).click();
	await page.reload();
	await expect(home).toHaveValue('15');
	await expect(away).toHaveValue('18');
	await finish(page);
	const history = await page.evaluate(() => JSON.parse(localStorage.getItem('padel_history_v1')!));
	expect(history).toHaveLength(1);
	const { data, summary } = history[0];
	expect(data.schedule).toHaveLength(1);
	expect(data.schedule[0].completed).toBe(true);
	expect(summary.roundCount).toBe(1);
	const match = data.schedule[0].matches[0];
	expect([match.score1, match.score2]).toEqual([15, 18]);
	expect(summary.winner.split(' & ').sort()).toEqual(
		match.team2.map((p: { name: string }) => p.name).sort()
	);
	for (const player of data.leaderboard) {
		const won = match.team2.some((p: { id: string }) => p.id === player.id);
		expect([player.played, player.wins, player.points]).toEqual([1, won ? 1 : 0, won ? 18 : 15]);
	}
});

test('Americano capacity shows the minimum rest when court use varies between rounds', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await players(
		page,
		Array.from({ length: 10 }, (_, index) => `Player ${index + 1}`)
	);
	await page.getByRole('button', { name: '1. Settings', exact: true }).click();
	await expect(
		page.getByRole('status').filter({ hasText: 'At least 2 players rest each round.' })
	).toBeVisible();
	await start(page);
	const rests = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('tournament-state')!).allRounds.map(
			(round: { byes: unknown[] }) => round.byes.length
		)
	);
	expect([...new Set(rests)].sort()).toEqual([2, 6]);
});

test('team capacity supports four teams on two courts', async ({ page }) => {
	await page.goto('/tournament/generator');
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await page.getByRole('switch', { name: 'Team Mexicano', exact: true }).check();
	await players(page, ['Team A', 'Team B', 'Team C', 'Team D']);
	await page.getByRole('button', { name: '1. Settings', exact: true }).click();
	await page.getByRole('button', { name: 'Decrease courts', exact: true }).click();
	await page.getByRole('button', { name: 'Increase courts', exact: true }).click();
	await start(page);
	await expect(page.getByRole('textbox', { name: /team 1 score/ })).toHaveCount(2);
});

for (const twist of [false, true])
	test(`Winners Court: split ${twist}, round movement and finish`, async ({ page }) => {
		await page.goto('/tournament/winners-court');
		await page
			.getByRole('switch', { name: 'Split partners after each round', exact: true })
			.setChecked(twist);
		await page.reload();
		await expect(
			page.getByRole('switch', { name: 'Split partners after each round', exact: true })
		).toBeChecked({ checked: twist });
		await players(
			page,
			Array.from({ length: 8 }, (_, i) => 'Mobile player ' + (i + 1))
		);
		await start(page, 'Start Winners Court');
		const teams = page.getByRole('button', { name: /^Team [12] Mobile player/ });
		const before = await teams.allTextContents();
		await teams.nth(0).click();
		await teams.nth(2).click();
		await healthy(page);
		await page.getByRole('button', { name: 'ADVANCE TO ROUND 2', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
		const after = await teams.allTextContents();
		const normalize = (xs: string[]) => xs.map((x) => x.replace(/^Team [12]\s*/, '').trim()).sort();
		if (!twist) expect(normalize(after)).toEqual(normalize(before));
		else expect(normalize(after)).not.toEqual(normalize(before));
		await finish(page);
	});

test('Bracket: tied scores, finalists, result correction, finish', async ({ page }) => {
	await page.goto('/tournament/bracket');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page, 'Generate Bracket');
	await expect(page.getByRole('button', { name: 'Add late player' })).toHaveCount(0);
	for (let m = 1; m <= 2; m++) {
		await page
			.getByRole('spinbutton', { name: `Semi-Finals match ${m} team 1 score`, exact: true })
			.fill('6');
		await page
			.getByRole('spinbutton', { name: `Semi-Finals match ${m} team 2 score`, exact: true })
			.fill('4');
	}
	await page.getByRole('spinbutton', { name: 'Final match 1 team 1 score', exact: true }).fill('6');
	await page.getByRole('spinbutton', { name: 'Final match 1 team 2 score', exact: true }).fill('6');
	await healthy(page);
	await page.getByRole('spinbutton', { name: 'Final match 1 team 2 score', exact: true }).fill('4');
	await finish(page);
});

test('Division: settings, score, standings, finish', async ({ page }) => {
	await page.goto('/tournament/division');
	await players(page, ['Team A', 'Team B', 'Team C', 'Team D']);
	await start(page, 'Generate Division Schedule');
	await scoreRound(page);
	await finish(page);
});

test('sharing: create, update, independent spectator and new tournament isolation', async ({
	page,
	browser
}) => {
	test.setTimeout(60_000);
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	const create = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const first = await (await create).json();
	expect(first.id ?? first.sessionId).toBeTruthy();
	const update = page.waitForResponse(
		(r) => r.url().includes('/snapshot') && r.request().method() === 'PUT'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const response = await update;
	expect(response.status()).toBe(200);
	await expect
		.poll(() => page.evaluate(() => navigator.clipboard.readText()))
		.toBe(new URL('/tournament/session/?code=' + first.shareCode, page.url()).href);
	const shareLink = await page.evaluate(() => navigator.clipboard.readText());
	const viewerContext = await browser.newContext({ viewport: { width: 320, height: 740 } });
	const viewer = await viewerContext.newPage();
	const document = await viewer.goto(shareLink);
	expect(document?.status()).toBe(200);
	expect((await viewer.reload())?.status()).toBe(200);
	await expect(viewer.getByText('Tournament options', { exact: true })).toBeVisible();
	await scoreRound(page);
	await expect(viewer.getByRole('heading', { name: /Round 2/, exact: false })).toBeVisible({
		timeout: 12000
	});
	await healthy(viewer);
	await finish(page);
	await expect(viewer.getByText('Completed tournament', { exact: true })).toBeVisible({
		timeout: 12000
	});
	await viewerContext.close();
	await page.getByRole('button', { name: 'Reset tournament', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Reset', exact: true }).click();
	await start(page);
	const newCreate = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const second = await (await newCreate).json();
	expect(second.shareCode).not.toBe(first.shareCode);
});

test('mobile navigation, support search, invalid file and missing session recovery', async ({
	page
}) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Menu', exact: true }).click();
	await page
		.getByRole('navigation', { name: 'Mobile navigation', exact: true })
		.getByRole('link', { name: 'Rules & support', exact: true })
		.click();
	await page.getByRole('searchbox', { name: 'Search support', exact: true }).fill('zzzzmissing');
	await expect(page.getByText(/No notes match/)).toBeVisible();
	await page.getByRole('searchbox').fill('');
	await page.locator('summary').first().click();
	await healthy(page);
	await page.getByRole('button', { name: 'Use dark theme', exact: true }).click();
	await healthy(page);
	await page.goto('/tournament/history');
	await page.locator('input[type=file]').setInputFiles({
		name: 'invalid.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{no')
	});
	await expect(
		page.getByText('The file is not a valid tournament export.', { exact: true })
	).toBeVisible();
	await page.goto('/tournament/session/NOTFOUND');
	await expect(page).toHaveURL(/\/tournament\/session\/\?code=NOTFOUND$/);
	await expect(page.getByText('Tournament code not found.', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Back to history', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Tournament History', exact: true })
	).toBeVisible();
	await healthy(page);
});

for (const size of [
	{ width: 320, height: 740 },
	{ width: 390, height: 844 },
	{ width: 844, height: 390 }
])
	test(`routes, themes and menu ${size.width}x${size.height}`, async ({ page }) => {
		for (const route of [
			'/',
			'/tournament',
			'/tournament/generator',
			'/tournament/division',
			'/tournament/bracket',
			'/tournament/winners-court',
			'/tournament/history',
			'/support',
			'/privacy',
			'/terms'
		]) {
			await page.setViewportSize(size);
			await page.goto(route);
			await healthy(page);
			const toggle = page.getByRole('button', { name: 'Use dark theme', exact: true });
			if (await toggle.count()) await toggle.click();
			await healthy(page);
		}
	});

test('match controls stay directly below all courts when the round changes', async ({
	page
}, testInfo) => {
	await page.addInitScript(() => localStorage.setItem('padelcompanion-theme', 'dark'));
	await page.goto('/tournament/generator');
	await players(page, ['Ada', 'Bo', 'Cia', 'Dan', 'Eva', 'Flo', 'Gia', 'Han']);
	await start(page);
	const controls = page.getByRole('region', { name: 'Tournament controls' });
	const grid = page.locator('.match-grid');
	await expect(grid.locator('article')).toHaveCount(2);
	for (const width of [320, 390, 1024]) {
		await page.setViewportSize({ width, height: 844 });
		await expect(page.locator('.match-grid + #tournament-tools')).toHaveCount(1);
		await page.getByRole('link', { name: 'Sharing & settings' }).click();
		await expect(controls).toBeInViewport();
		const bar = await controls.boundingBox();
		const matches = await grid.boundingBox();
		const standings = await page.locator('#leaderboard-full').boundingBox();
		expect(bar!.y).toBeGreaterThanOrEqual(matches!.y + matches!.height - 1);
		expect(bar!.y + bar!.height).toBeLessThan(standings!.y);
		for (const button of await controls.getByRole('button').all()) {
			const box = await button.boundingBox();
			expect(box!.width).toBeGreaterThanOrEqual(44);
			expect(box!.height).toBeGreaterThanOrEqual(44);
		}
		await healthy(page);
		await controls.screenshot({ path: testInfo.outputPath('controls-' + width + '.png') });
	}
	await scoreRound(page);
	await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
	await expect(page.locator('.match-grid + #tournament-tools')).toHaveCount(1);
	await expect(controls).toHaveCount(1);
});

test('round feedback identifies the next draw and focuses the missing court', async ({
	page
}, testInfo) => {
	await page.addInitScript(() => localStorage.setItem('padelcompanion-theme', 'dark'));
	await page.goto('/tournament/generator');
	await players(page, ['Ada', 'Bo', 'Cia', 'Dan', 'Eva', 'Flo', 'Gia', 'Han']);
	const generate = page.getByRole('button', { name: 'Generate Match Schedule' });
	await generate.evaluate((button: HTMLButtonElement) => {
		button.click();
		button.click();
	});
	await expect(page.getByRole('button', { name: 'Starting tournament…' })).toBeDisabled();
	const notice = page.locator('.toast');
	await expect(notice).toContainText('Round 1 is ready');
	const home = page.getByRole('textbox', { name: /team 1 score/ });
	await home.first().fill('14');
	await page.locator('#finish-round').click();
	await expect(notice).toContainText('Enter the score for');
	await expect(home.nth(1)).toBeFocused();
	await expect(home.nth(1)).toHaveAttribute('aria-invalid', 'true');
	await home.nth(1).fill('13');
	await expect(page.locator('.match-sheet').getByText('Result entered')).toHaveCount(2);
	await page.locator('#finish-round').evaluate((button: HTMLButtonElement) => {
		button.click();
		button.click();
	});
	await expect(notice).toContainText('Round 2 is ready');
	await expect(notice).toContainText('Round 1 complete · 2 courts');
	const heading = page.getByRole('heading', { name: 'Round 2', exact: true });
	await expect
		.poll(
			async () =>
				(await heading.boundingBox())!.y -
				(await notice.evaluate((el) => el.getBoundingClientRect().bottom))
		)
		.toBeGreaterThanOrEqual(0);
	await expect(heading).toBeInViewport();
	await expect(heading).toBeFocused();
	await expect(page.locator('.toast')).toBeInViewport();
	expect((await notice.boundingBox())!.y).toBeGreaterThanOrEqual(
		(await page.locator('header.fixed').boundingBox())!.height
	);
	expect(
		await page.evaluate(() => JSON.parse(localStorage.getItem('tournament-state')!).schedule.length)
	).toBe(2);
	await page.screenshot({ path: testInfo.outputPath('round-ready.png') });
	await expect(notice).toHaveCount(0, { timeout: 7000 });
});

test('the last scheduled round confirms completion without announcing another draw', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await players(page, ['Ada', 'Bo', 'Cia', 'Dan']);
	await start(page);
	for (const number of [1, 2, 3]) {
		await scoreRound(page);
		await expect(page.locator('.toast strong')).toHaveText(
			number === 3 ? 'Round 3 complete' : 'Round ' + (number + 1) + ' is ready'
		);
	}
	await expect(page.locator('#finish-round')).toHaveCount(0);
});

test('a failed history write keeps the last round playable and can be retried', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await players(page, ['Ada', 'Bo', 'Cia', 'Dan']);
	await start(page);
	await page.getByRole('textbox', { name: /team 1 score/ }).fill('14');
	await page.evaluate(() => {
		const setItem = Storage.prototype.setItem;
		Storage.prototype.setItem = function (key, value) {
			if (key === 'padel_history_v1') {
				Storage.prototype.setItem = setItem;
				throw new DOMException('Storage is full', 'QuotaExceededError');
			}
			return setItem.call(this, key, value);
		};
	});
	await page.getByRole('button', { name: 'Finish tournament', exact: true }).click();
	await page.getByRole('button', { name: 'Finish & Celebrate', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('Could not save to history');
	await expect(page.getByRole('textbox', { name: /team 1 score/ })).toHaveValue('14');
	await finish(page);
	const records = await page.evaluate(() => JSON.parse(localStorage.getItem('padel_history_v1')!));
	expect(records).toHaveLength(1);
	expect(records[0].data.leaderboard.map((p: { played: number }) => p.played)).toEqual([
		1, 1, 1, 1
	]);
});

test('preferences, clock, undo and late player dialogs', async ({ page }) => {
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	await page.getByRole('button', { name: 'Start round clock', exact: true }).click();
	await expect(page.locator('.round-clock')).toContainText('Running');
	await page.getByRole('button', { name: 'Pause round clock', exact: true }).click();
	await expect(page.locator('.round-clock')).toContainText('Paused');
	await page.getByRole('button', { name: 'Reset round clock', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Reset clock', exact: true }).click();
	await page.getByRole('button', { name: 'Display preferences', exact: true }).click();
	await healthy(page);
	const display = page.getByRole('dialog', { name: 'Display preferences' });
	await expect(display.getByRole('slider', { name: 'Match text size' })).toBeVisible();
	await expect(display.getByRole('group', { name: 'Courts per row' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await scoreRound(page);
	await page.getByRole('button', { name: 'Undo last action', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Round 1', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Add late player', exact: true }).click();
	await healthy(page);
	await page.getByRole('dialog').getByRole('textbox').fill('Late Mobile Player');
	await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'Switch to Mexicano?', exact: true })
	).toBeVisible();
	await page.getByRole('button', { name: 'Switch & Add', exact: true }).click();
	await scoreRound(page);
	await expect(page.getByText('Late Mobile Player', { exact: true }).first()).toBeVisible();
	await healthy(page);
});

for (const [format, startLabel] of [
	['generator', 'Generate Match Schedule'],
	['winners-court', 'Start Winners Court'],
	['bracket', 'Generate Bracket']
]) {
	test(`Display preferences change the rendered ${format} matches`, async ({
		page,
		isMobile
	}, testInfo) => {
		await page.goto('/tournament/' + format);
		await players(page, ['Ada', 'Bo', 'Cia', 'Dan', 'Eva', 'Flo', 'Gia', 'Han']);
		await start(page, startLabel);
		const trigger = page.getByRole('button', { name: 'Display preferences', exact: true });
		const panel = page.getByRole('dialog', { name: 'Display preferences' });
		const slider = panel.getByRole('slider', { name: 'Match text size' });
		const columns = panel.getByRole('group', { name: 'Courts per row' });
		const cards = page.locator('#current-matches .match-grid').first();
		const fontSize = (selector: string) =>
			page
				.locator(selector)
				.first()
				.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
		const player = format === 'generator' ? '.team-names' : '.match-name';
		const score = format === 'generator' ? '.score-entry input' : '.bracket-column input';

		if (format === 'generator') {
			await page.getByRole('textbox', { name: /match 1 team 1 score/ }).fill('14');
			await page.getByRole('textbox', { name: /match 2 team 1 score/ }).fill('13');
		}
		const nameSize = await fontSize(player);
		const scoreSize = format === 'winners-court' ? 0 : await fontSize(score);
		await trigger.click();
		await expect(columns).toBeHidden();
		const before = await slider.boundingBox();
		await slider.press('End');
		await expect(slider).toHaveAttribute('aria-valuetext', '350%');
		expect((await slider.boundingBox())!.y).toBeCloseTo(before!.y, 0);
		await expect.poll(() => fontSize(player)).toBeCloseTo(nameSize * 3.5, 1);
		if (scoreSize) await expect.poll(() => fontSize(score)).toBeCloseTo(scoreSize * 3.5, 1);
		if (isMobile) {
			await slider.tap({ position: { x: 12, y: 20 } });
			await expect(slider).not.toHaveValue('350');
			await page.touchscreen.tap(4, 90);
		} else {
			await page.keyboard.press('Escape');
			await expect(trigger).toBeFocused();
		}
		await expect(panel).toBeHidden();
		await page.setViewportSize({ width: 1200, height: 850 });
		await trigger.click();
		if (format === 'bracket') await expect(columns).toHaveCount(0);
		else {
			for (const n of [1, 2]) {
				const option = columns.getByRole('button', { name: String(n), exact: true });
				await option.click();
				await expect(option).toHaveAttribute('aria-pressed', 'true');
				expect(
					await cards.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
				).toBe(n);
			}
		}
		await slider.press('End');
		await panel.getByRole('button', { name: 'Close display preferences' }).click();
		await page.reload();
		await trigger.click();
		await expect(slider).toHaveValue('350');
		if (format !== 'bracket')
			await expect(columns.getByRole('button', { name: '2' })).toHaveAttribute(
				'aria-pressed',
				'true'
			);
		await slider.press('Home');
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Court view', exact: true }).click();
		const court = '#current-matches .padel-court ';
		const scoreControl = court + (format === 'winners-court' ? '.score button' : '.score input');
		const courtNameSize = await fontSize(court + '.player');
		const courtScoreSize = await fontSize(scoreControl);
		await trigger.click();
		await slider.press('End');
		await page.keyboard.press('Escape');
		await expect.poll(() => fontSize(court + '.player')).toBeCloseTo(courtNameSize * 7, 1);
		await expect.poll(() => fontSize(scoreControl)).toBeCloseTo(courtScoreSize * 7, 1);
		await healthy(page);
		await page.setViewportSize({ width: 390, height: 844 });
		const firstCourt = page.locator('#current-matches .padel-court').first();
		expect(
			await firstCourt.evaluate((el) => {
				const bounds = el.getBoundingClientRect();
				return Array.from(el.querySelectorAll('.player, .score')).every((item) => {
					const box = item.getBoundingClientRect();
					return box.top >= bounds.top && box.bottom <= bounds.bottom + 1;
				});
			})
		).toBe(true);
		if (format === 'generator') {
			await expect(page.getByRole('textbox', { name: /match 1 team 1 score/ })).toHaveValue('14');
			await page.locator('#finish-round').click();
			await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
			await expect.poll(() => fontSize(court + '.player')).toBeCloseTo(courtNameSize * 7, 1);
		}

		if (isMobile && format === 'generator') {
			await trigger.tap();
			await page.screenshot({ path: testInfo.outputPath('display-mobile.png') });
		}
	});
}

test('player add/remove, duplicate import, list/grid and clear cancellation', async ({ page }) => {
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan', 'Anna']);
	await expect(page.getByRole('button', { name: 'Remove Anna', exact: true })).toHaveCount(1);
	await page.getByRole('textbox', { name: 'Player name', exact: true }).fill('Elsa');
	await page.getByRole('textbox', { name: 'Player name', exact: true }).press('Enter');
	await expect(page.getByRole('button', { name: 'Remove Elsa', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Grid View', exact: true }).click();
	await healthy(page);
	await page.getByRole('button', { name: 'List View', exact: true }).click();
	await page.getByRole('button', { name: 'Remove Elsa', exact: true }).click();
	await page.getByRole('button', { name: 'Clear', exact: true }).click();
	await healthy(page);
	await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Remove Anna', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Clear', exact: true }).click();
	await page.getByRole('button', { name: 'Clear All', exact: true }).click();
	await expect(
		page.getByRole('button', { name: 'Generate Match Schedule', exact: true })
	).toBeDisabled();
});

test('offline sharing preserves the tournament and shows a readable error', async ({ page }) => {
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	await page.route('**/api/tournament-sessions', (route) => route.abort());
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	await expect(
		page.getByText(
			'Could not connect. Your tournament is saved on this device. Try again when online.',
			{ exact: true }
		)
	).toBeVisible();
	// Replacing a notification must leave only the current toast and dismiss correctly.
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Share link', exact: true })).toBeEnabled();
	await expect(page.locator('.toast')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(page.locator('.toast')).toHaveCount(0);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Share link', exact: true })).toBeEnabled();
	await page.getByRole('button', { name: 'Close notification', exact: true }).click();
	await expect(page.locator('.toast')).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Round 1', exact: true })).toBeVisible();
	await healthy(page);
});

for (const format of ['bracket', 'winners-court'])
	test(`${format}: independent spectator is read only`, async ({ page, browser }) => {
		await page.goto('/tournament/' + format);
		await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
		await start(page, format === 'bracket' ? 'Generate Bracket' : 'Start Winners Court');
		const created = page.waitForResponse(
			(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
		);
		await page.getByRole('button', { name: 'Share link', exact: true }).click();
		const data = await (await created).json();
		const viewerContext = await browser.newContext({
			viewport: { width: 320, height: 740 },
			isMobile: true,
			hasTouch: true
		});
		const viewer = await viewerContext.newPage();
		await viewer.goto(new URL('/tournament/session/' + data.shareCode, page.url()).href);
		await expect(viewer.getByText('Tournament options', { exact: true })).toBeVisible();
		await healthy(viewer);
		const follow = viewer.getByRole('region', { name: 'Follow me' });
		await follow.getByRole('combobox').selectOption({ label: 'Anna' });
		await expect(follow).toContainText('Against');
		await expect(follow).toContainText('Round 1');
		if (format === 'bracket') {
			await expect(viewer.getByRole('spinbutton').first()).toBeVisible();
			await expect(viewer.getByRole('spinbutton').first()).toBeDisabled();
		} else {
			await expect(viewer.getByRole('button', { name: /^Team 1/ }).first()).toBeDisabled();
			await expect(viewer.getByRole('button', { name: /ADVANCE TO ROUND/ })).toHaveCount(0);
		}
		await viewer.getByRole('link', { name: 'TV view' }).click();
		const board = viewer.getByRole('region', { name: 'TV scoreboard' });
		await expect(board).toContainText('Anna');
		await expect(board.locator('.padel-court').first()).toBeVisible();
		await expect(board.locator('input')).toHaveCount(0);
		await viewerContext.close();
	});

test('division full schedule dialog and all round completion', async ({ page }) => {
	test.setTimeout(60000);
	await page.goto('/tournament/division');
	await players(page, ['Team A', 'Team B', 'Team C', 'Team D']);
	await start(page, 'Generate Division Schedule');
	await page.getByRole('button', { name: 'View Full Schedule Matrix', exact: true }).click();
	await healthy(page);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Add late player' })).toHaveCount(0);
	for (let round = 0; round < 6; round++) await scoreRound(page);
	for (let wave = 0; wave < 2; wave++) {
		await expect(page.getByRole('heading', { name: 'Semifinal', exact: true })).toBeVisible();
		await expect(page.getByRole('textbox', { name: /team 1 score/ })).toHaveCount(1);
		if (wave === 0) {
			await scoreRound(page, '12', '12');
			await expect(page.getByRole('heading', { name: 'Semifinal', exact: true })).toBeVisible();
		}
		await scoreRound(page);
	}
	await expect(page.getByRole('heading', { name: 'Final', exact: true })).toBeVisible();
	await scoreRound(page);
	await expect(page.locator('#finish-round')).toHaveCount(0);
	await healthy(page);
	await finish(page);
	const champion = await page
		.getByText('CHAMPION', { exact: true })
		.locator('..')
		.getByRole('heading')
		.innerText();
	const created = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const { shareCode } = await (await created).json();
	await page.goto('/tournament/session/?code=' + shareCode);
	await expect(page.getByRole('heading', { name: 'Group stage standings' })).toBeVisible();
	await expect(
		page.getByText('CHAMPION', { exact: true }).locator('..').getByRole('heading')
	).toHaveText(champion);
});

for (const mode of ['Race to', 'Timed'])
	test(`scoring ${mode}, custom courts and saved settings`, async ({ page }) => {
		await page.goto('/tournament/generator');
		await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
		await page.getByRole('button', { name: '1. Settings', exact: true }).click();
		await page.getByRole('button', { name: /Total Points/ }).click();
		await page.getByRole('option', { name: mode, exact: true }).click();
		await healthy(page);
		await page.getByRole('button', { name: /Court Label/ }).click();
		await page.getByRole('option', { name: 'Custom Names', exact: true }).click();
		await page
			.getByRole('textbox', { name: 'Custom name for court 1', exact: true })
			.fill(longName);
		await healthy(page);
		await page.reload();
		await expect(page.getByRole('button', { name: new RegExp(mode) })).toBeVisible();
		await start(page);
		await scoreRound(page, '14', mode === 'Timed' ? '8' : '10');
		await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
	});

test('fixed partners with long names and Mexicano pairing settings', async ({ page }) => {
	await page.goto('/tournament/generator');
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await players(page, [longName, 'Bo', 'Cia', 'Dan']);
	await page.getByRole('button', { name: 'Add Fixed Pair', exact: true }).click();
	await page.getByRole('button', { name: /Select Player 1/ }).click();
	await healthy(page);
	await page.getByRole('option', { name: longName, exact: true }).click();
	await healthy(page);
	await page.getByRole('button', { name: /Select Player 2/ }).click();
	await page.getByRole('option', { name: 'Bo', exact: true }).click();
	await page.getByRole('button', { name: 'Confirm Pair', exact: true }).click();
	await healthy(page);
	await page.getByRole('button', { name: '1. Settings', exact: true }).click();
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await page.getByRole('button', { name: /Unlimited/ }).click();
	await page.getByRole('option', { name: 'No repeats', exact: true }).click();
	await page.getByRole('button', { name: /Optimal/ }).click();
	await page.getByRole('option', { name: '1&3 vs 2&4', exact: true }).click();
	await page.getByRole('switch', { name: 'Strict Pattern', exact: true }).check();
	await healthy(page);
	await start(page);
});

test('valid export import and history deletion cancellation', async ({ page }) => {
	test.setTimeout(60_000);
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	await scoreRound(page);
	await finish(page);
	await page.goto('/tournament/history');
	const downloading = page.waitForEvent('download');
	await page.getByTitle('Download JSON', { exact: true }).click();
	const download = await downloading;
	await page.locator('input[type=file]').setInputFiles((await download.path())!);
	await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
	await page.goto('/tournament/history');
	await healthy(page);
	await page.getByTitle('Delete', { exact: true }).first().click();
	await healthy(page);
	await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Restore', exact: true }).first()).toBeVisible();
	await page.getByTitle('Delete', { exact: true }).first().click();
	await page.getByRole('button', { name: 'Delete Permanently', exact: true }).click();
	await healthy(page);
});

test('support form validation and touch input sizing', async ({ page }) => {
	await page.goto('/support');
	await page.getByRole('button', { name: 'Open email with message', exact: true }).click();
	expect(
		await page
			.getByRole('textbox', { name: 'Name', exact: true })
			.evaluate((e: HTMLInputElement) => e.validity.valueMissing)
	).toBe(true);
	await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Mobile Test');
	await page.getByRole('textbox', { name: 'Email', exact: true }).fill('invalid');
	expect(
		await page
			.getByRole('textbox', { name: 'Email', exact: true })
			.evaluate((e: HTMLInputElement) => e.validity.typeMismatch)
	).toBe(true);
	await page.getByRole('textbox', { name: 'Email', exact: true }).fill('mobile@example.test');
	await page.getByRole('combobox', { name: 'Subject', exact: true }).selectOption('Bug report');
	await page.getByRole('textbox', { name: 'Message', exact: true }).fill(longName);
	for (const input of await page.locator('form input, form textarea, form select').all())
		expect(
			await input.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
		).toBeGreaterThanOrEqual(16);
	await healthy(page);
});

for (const team of [false, true])
	test(`late entrant preserves player/team mode ${team}`, async ({ page }) => {
		await page.goto('/tournament/generator');
		if (team) await page.getByRole('switch', { name: 'Team Americano', exact: true }).check();
		await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
		await start(page);
		await scoreRound(page);
		await page.getByRole('button', { name: 'Add late player', exact: true }).click();
		await page.getByRole('dialog').getByRole('textbox').fill('Late Entrant');
		await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
		await page.getByRole('button', { name: 'Switch & Add', exact: true }).click();
		await expect(
			page.getByText(team ? 'Team Mexicano' : 'Mexicano', { exact: true })
		).toBeVisible();
		await scoreRound(page);
		await finish(page);
		await page.goto('/tournament/history');
		const downloading = page.waitForEvent('download');
		await page.getByTitle('Download JSON', { exact: true }).click();
		const download = await downloading;
		const snapshot = JSON.parse(await readFile((await download.path())!, 'utf8'));
		expect(snapshot.state.players).toHaveLength(5);
		expect(snapshot.state.format).toBe(team ? 'teamMexicano' : 'mexicano');
	});

test('standings search, ranking, player history, manual rest and copying results', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/tournament/generator');
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan', 'Elsa']);
	await start(page);
	await page.getByRole('button', { name: 'Bo (0)', exact: true }).click();
	await scoreRound(page);
	await page.getByRole('button', { name: 'Toggle scores', exact: true }).click();
	for (const name of ['Wins', 'Win%', 'Pts%', 'Points']) {
		await page.getByRole('button', { name, exact: true }).click();
		await healthy(page);
	}
	await page.getByRole('searchbox', { name: 'Search players...', exact: true }).fill('Anna');
	await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
	await page.getByRole('table').getByText('Anna', { exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Match history', exact: true })).toBeVisible();
	await healthy(page);
	await page.keyboard.press('Escape');
	await page.getByRole('searchbox', { name: 'Search players...', exact: true }).fill('');
	await page.getByRole('button', { name: 'Share Results', exact: true }).click();
	await expect(page.getByText('Leaderboard copied to clipboard!', { exact: true })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Anna:');
});

test('division management, reassignment and two parallel divisions', async ({ page }) => {
	await page.goto('/tournament/division');
	await page.getByRole('button', { name: 'Increase courts for division A', exact: true }).click();
	await page.getByRole('button', { name: 'Decrease courts for division A', exact: true }).click();
	await page.getByRole('button', { name: 'Add Division', exact: true }).click();
	await page.getByRole('textbox', { name: 'Division 2 name', exact: true }).fill('B');
	await healthy(page);
	await page.getByRole('button', { name: 'Remove division B', exact: true }).click();
	await expect(page.getByRole('textbox', { name: 'Division 2 name', exact: true })).toHaveCount(0);
	await page.getByRole('button', { name: 'Add Division', exact: true }).click();
	await players(
		page,
		Array.from({ length: 8 }, (_, i) => 'Mobile Team ' + (i + 1))
	);
	const cycle = page.getByRole('button', { name: 'Cycle division', exact: true });
	await cycle.nth(0).click();
	await expect(page.getByRole('button', { name: 'Generate Division Schedule' })).toBeDisabled();
	await expect(page.getByText(/needs a second team to play a match/)).toBeVisible();
	for (let i = 1; i < 4; i++) await cycle.nth(i).click();
	await start(page, 'Generate Division Schedule');
	await expect(page.getByRole('textbox', { name: /team 1 score/ })).toHaveCount(2);
	await scoreRound(page);
	await finish(page);
});

test('upgrading an active host keeps the original spectator code after an offline restart', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	const creating = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const session = await (await creating).json();
	await page.evaluate(({ id, shareCode, editToken, updatedAt }) => {
		const saved = JSON.parse(localStorage.getItem('tournament-state')!);
		delete saved.tournamentId;
		const oldLink = { id, shareCode, editToken, updatedAt };
		localStorage.setItem('tournament-state', JSON.stringify(saved));
		localStorage.setItem(
			'tournament-cloud-links',
			JSON.stringify({ [saved.tournamentName]: oldLink, __active: oldLink })
		);
	}, session);
	const lookup = (url: URL) => url.pathname === '/api/tournament-sessions/' + session.shareCode;
	await page.route(lookup, (route) => route.abort());
	const offline = page.waitForEvent('requestfailed', (req) => lookup(new URL(req.url())));
	await page.reload();
	await offline;
	await expect(page.getByRole('heading', { name: 'Round 1', exact: true })).toBeVisible();
	await page.unroute(lookup);
	const writing = page.waitForResponse(
		(r) =>
			r.url().includes('/api/tournament-sessions') && ['PUT', 'POST'].includes(r.request().method())
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const response = await writing;
	expect(response.request().method()).toBe('PUT');
	expect((await response.json()).shareCode).toBe(session.shareCode);
});

test('an imported legacy tournament cannot publish into the previous host session', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	const creating = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const original = await (await creating).json();
	const legacy = structuredClone(original.snapshot);
	delete legacy.state.tournamentId;
	delete legacy.state.completedAt;
	legacy.state.tournamentName = 'Imported cup';
	await page.goto('/tournament/history');
	await page.locator('input[type=file]').setInputFiles({
		name: 'old.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(legacy))
	});
	await expect(page.getByRole('heading', { name: 'Round 1', exact: true })).toBeVisible();
	const writing = page.waitForResponse(
		(r) =>
			r.url().includes('/api/tournament-sessions') && ['POST', 'PUT'].includes(r.request().method())
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const copy = await (await writing).json();
	expect(copy.shareCode).not.toBe(original.shareCode);
	const originalSession = await page.request.get('/api/tournament-sessions/' + original.shareCode);
	expect((await originalSession.json()).snapshot.state.tournamentName).toBe(
		original.snapshot.state.tournamentName
	);
});

test('resume matchday from home and find the next missing court score', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('padelcompanion-theme', 'dark'));
	await page.goto('/');
	await expect(
		page.locator('main').getByRole('link', { name: 'Create a tournament' })
	).toBeVisible();
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan', 'Eva', 'Filip', 'Gina', 'Hugo']);
	await start(page);
	const sheets = page.locator('.match-sheet');
	expect(await sheets.count()).toBe(2);
	const field = sheets.first().getByRole('textbox').first();
	await expect(field).toHaveAttribute('placeholder', 'Enter');
	await expect(field.locator('..')).toContainText('Points');
	await field.focus();
	await expect(field).toHaveCSS('outline-style', 'solid');
	await field.fill('0');
	await expect(field).toHaveValue('0');
	await field.fill('');
	await expect(page.locator('.round-progress a')).toHaveAttribute('href', '#score-0-0');
	await sheets.first().locator('summary').click();
	await sheets
		.first()
		.locator('fieldset')
		.first()
		.getByRole('button', { name: '14', exact: true })
		.click();
	await expect(page.locator('.round-progress a')).toHaveAttribute('href', '#score-0-1');
	await page.goto('/');
	await page.getByRole('link', { name: /^Continue / }).click();
	await expect(sheets.first().getByRole('textbox').first()).toHaveValue('14');
	await sheets.nth(1).getByRole('textbox').first().fill('12');
	await expect(page.getByText('All results entered', { exact: true })).toBeVisible();
	await finish(page);
	await page.goto('/');
	await expect(page.getByRole('link', { name: /^Continue / })).toHaveCount(0);
});

test('home resumes the last active format and falls back after it finishes', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => {
		localStorage.setItem(
			'tournament-state',
			JSON.stringify({
				isLocked: true,
				format: 'mexicano',
				tournamentName: 'Lunch club',
				sessionStartedAt: 20,
				schedule: [{ number: 3 }]
			})
		);
		localStorage.setItem(
			'tournament-state-division',
			JSON.stringify({
				isLocked: true,
				format: 'division',
				tournamentName: 'Club league',
				sessionStartedAt: 10,
				schedule: [{ number: 2 }]
			})
		);
		localStorage.setItem('last-tournament-route', '/tournament/division/');
	});
	await page.reload();
	await expect(page.getByRole('link', { name: 'Continue Club league' })).toHaveAttribute(
		'href',
		'/tournament/division'
	);
	await page.evaluate(() => {
		const key = 'tournament-state-division';
		localStorage.setItem(
			key,
			JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), completedAt: 30 })
		);
	});
	await page.reload();
	await expect(page.getByRole('link', { name: 'Continue Lunch club' })).toHaveAttribute(
		'href',
		'/tournament/generator'
	);
	await expect(page.locator('.hero-actions')).toContainText('Round 3');
});

test('choosing Mexicano on the home page opens its settings and preserves later format changes', async ({
	page
}) => {
	await page.goto('/');
	await page
		.locator('#formats')
		.getByRole('link', { name: /^Mexicano/ })
		.click();
	await expect(page.getByRole('button', { name: 'Mexicano', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.getByRole('button', { name: 'Americano', exact: true }).click();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Americano', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

for (const [firstScore, firstPlaces, thirdPlaces] of [
	['12', 4, 0],
	['14', 2, 2]
] as const) {
	test(`Americano podium includes all ${firstPlaces} tied winners and ${thirdPlaces} tied third places`, async ({
		page
	}) => {
		const names = ['Ada', 'Bo', 'Cia', 'Dan'];
		await page.goto('/tournament/generator');
		await players(page, names);
		await start(page);
		await scoreRound(page, firstScore, String(24 - Number(firstScore)));
		await scoreRound(page, '12', '12');
		await scoreRound(page, '12', '12');
		await finish(page);

		const podium = page.getByRole('region', { name: 'Final podium' });
		for (const name of names) await expect(podium.getByText(name, { exact: true })).toBeVisible();
		await expect(podium.getByText('#1', { exact: true })).toHaveCount(firstPlaces);
		await expect(podium.locator('.first svg')).toHaveCount(firstPlaces);
		await expect(podium.getByText('#3', { exact: true })).toHaveCount(thirdPlaces);
	});
}

test('a manual rest moves Team Americano fixtures and survives reload', async ({ page }) => {
	await page.goto('/tournament/generator');
	await page.getByRole('switch', { name: 'Team Americano', exact: true }).check();
	await players(page, ['Team A', 'Team B', 'Team C', 'Team D', 'Team E', 'Team F']);
	await start(page);
	const originalDraw = await page.evaluate(() => {
		const saved = JSON.parse(localStorage.getItem('tournament-state')!);
		return { draw: saved.allRounds, original: saved.originalAllRounds };
	});
	expect(originalDraw.original).toBeNull();
	await page.getByRole('button', { name: 'Team A (0)', exact: true }).click();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Team A (0)', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await scoreRound(page);
	expect(
		await page.evaluate(
			() => JSON.parse(localStorage.getItem('tournament-state')!).originalAllRounds
		)
	).toEqual(originalDraw.draw);
	await expect(
		page
			.getByText('Resting Players:', { exact: true })
			.locator('..')
			.getByText('Team A', { exact: true })
	).toBeVisible();
	await expect(page.locator('.match-grid').getByText('Team A', { exact: true })).toHaveCount(0);
});

test('late Winners Court entrant plays after joining the queue', async ({ page }) => {
	await page.goto('/tournament/winners-court');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page, 'Start Winners Court');
	await page.getByRole('button', { name: 'Add late player', exact: true }).click();
	await page.getByRole('dialog').getByRole('textbox').fill('Elsa');
	await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
	await page.reload();
	await page.getByRole('button', { name: /^Team 1 / }).click();
	await page.getByRole('button', { name: 'ADVANCE TO ROUND 2', exact: true }).click();
	await expect(page.getByRole('button', { name: /^Team [12] .*Elsa/ })).toBeVisible();
});

test('five entrants finish a bracket across a reload with exactly four scored matches', async ({
	page
}) => {
	await page.goto('/tournament/bracket');
	await players(page, ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo']);
	await start(page, 'Generate Bracket');
	let scored = 0;
	for (const round of ['Quarter-Finals', 'Semi-Finals', 'Final']) {
		const home = page.getByRole('spinbutton', {
			name: new RegExp('^' + round + ' match [0-9]+ team 1 score$')
		});
		for (let i = 0; i < (await home.count()); i++) {
			const field = home.nth(i);
			if (await field.isDisabled()) continue;
			const label = await field.getAttribute('aria-label');
			await field.fill('6');
			await page
				.getByRole('spinbutton', { name: label!.replace('team 1', 'team 2'), exact: true })
				.fill('3');
			scored++;
		}
		if (round === 'Quarter-Finals') await page.reload();
	}
	expect(scored).toBe(4);
	await finish(page);
	await page.goto('/tournament/history');
	const downloadEvent = page.waitForEvent('download');
	await page.getByTitle('Download JSON', { exact: true }).click();
	const saved = JSON.parse(await readFile((await (await downloadEvent).path())!, 'utf8'));
	expect(saved.state.bracket.matches.at(-1).winnerId).toBeTruthy();
});

test('Americano skill levels persist and generate closer matches with every partner', async ({
	page
}, testInfo) => {
	if (testInfo.project.name === 'desktop') await page.setViewportSize({ width: 1280, height: 800 });
	const names = ['Ada', 'Bo', 'Cia', 'Dan', 'Eva', 'Flo', 'Gia', 'Han'];
	const skills = [7, 3, 4, 8, 2, 6, 9, 5];
	await page.goto('/tournament/generator');
	const balance = page.getByRole('switch', { name: 'Balance by skill level' });
	await expect(balance).not.toBeChecked();
	const teamMode = page.getByRole('switch', { name: 'Team Americano' });
	await teamMode.check();
	await expect(balance).toHaveCount(0);
	await teamMode.uncheck();
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await expect(balance).toHaveCount(0);
	await page.getByRole('button', { name: 'Americano', exact: true }).click();
	await balance.check();
	await players(page, names);
	for (const [i, name] of names.entries()) {
		const level = page.getByRole('combobox', { name: 'Skill level for ' + name });
		await expect(level).toHaveValue('5');
		await level.selectOption(String(skills[i]));
	}
	await page.reload();
	await expect(balance).toBeChecked();
	await page.getByRole('button', { name: '2. Players', exact: true }).click();
	for (const [i, name] of names.entries()) {
		await expect(page.getByRole('combobox', { name: 'Skill level for ' + name })).toHaveValue(
			String(skills[i])
		);
	}
	await start(page);
	const rounds = (await page.evaluate(
		() => JSON.parse(localStorage.getItem('tournament-state')!).allRounds
	)) as {
		matches: {
			team1: { name: string; skill: number }[];
			team2: { name: string; skill: number }[];
		}[];
	}[];
	const partnerships = new Set<string>();
	const gaps: number[] = [];
	for (const round of rounds) {
		for (const { team1, team2 } of round.matches) {
			for (const team of [team1, team2])
				partnerships.add(
					team
						.map((p) => p.name)
						.sort()
						.join('/')
				);
			gaps.push(Math.abs(team1[0].skill + team1[1].skill - team2[0].skill - team2[1].skill));
		}
	}
	expect(rounds).toHaveLength(7);
	expect(partnerships.size).toBe(28);
	// The standard draw for these same levels has a total gap of 44 and a worst gap of 12.
	expect(gaps.reduce((a, b) => a + b, 0)).toBeLessThan(44);
	expect(Math.max(...gaps)).toBeLessThan(12);
	await scoreRound(page);
	await expect(page.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
});

test('a 32-player Americano draw can be shared and updated on two courts', async ({ page }) => {
	const names = Array.from({ length: 32 }, (_, index) => `Player ${index + 1}`);
	await page.goto('/tournament/generator');
	await players(page, names);
	await start(page);

	const publish = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const created = await publish;
	expect(created.status()).toBe(201);
	expect(await created.request().headerValue('content-encoding')).toBe('gzip');
	const { shareCode } = await created.json();

	const nextRound = page.waitForResponse(
		async (r) =>
			r.url().endsWith('/snapshot') &&
			r.request().method() === 'PUT' &&
			r.ok() &&
			(await r.json()).snapshot.state.currentRound === 2
	);
	await scoreRound(page);
	expect(await (await nextRound).request().headerValue('content-encoding')).toBe('gzip');
	await page.goto('/tournament/session/?code=' + shareCode);
	const follow = page.getByRole('combobox', { name: 'Follow me' });
	await expect(follow.locator('option')).toHaveCount(33);
	await follow.selectOption({ label: names[0] });
	await expect(page.getByRole('region', { name: 'Follow me' })).toContainText('Round 2');
});

test('follow me on mobile: 16 entrants, private ratings and the full live standings', async ({
	page,
	browser
}) => {
	test.setTimeout(90000);
	const names = Array.from({ length: 16 }, (_, i) => 'Player ' + String(i + 1).padStart(2, '0'));
	await page.goto('/tournament/generator');
	await page.getByRole('switch', { name: 'Balance by skill level' }).check();
	await players(page, names);
	await page
		.getByRole('combobox', { name: 'Skill level for Player 01', exact: true })
		.selectOption('9');
	await start(page);
	const created = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const response = await created;
	expect(response.status()).toBe(201);
	expect(await snapshotRequestText(response.request())).not.toContain('"skill":');
	const shared = await response.json();
	const { state } = shared.snapshot;
	expect(JSON.stringify(state)).not.toContain('"skill":');
	const local = await page.evaluate(() => JSON.parse(localStorage.getItem('tournament-state')!));
	expect(local.players.find((p: { name: string }) => p.name === 'Player 01').skill).toBe(9);
	const context = await browser.newContext({
		viewport: { width: 320, height: 740 },
		isMobile: true,
		hasTouch: true
	});
	try {
		const viewer = await context.newPage();
		const url = new URL('/tournament/session/?code=' + shared.shareCode, page.url()).href;
		await viewer.goto(url);
		const card = viewer.getByRole('region', { name: 'Follow me' });
		const select = card.getByRole('combobox', { name: 'Follow me' });
		await expect(select.locator('option')).toHaveCount(17);
		const current = state.schedule[0].matches[0];
		await select.selectOption(String(current.team1[0].id));
		await expect(card).toContainText('With ' + current.team1[1].name);
		await expect(card).toContainText(
			'Against ' + current.team2.map((p: { name: string }) => p.name).join(' / ')
		);
		const rest = state.schedule[0].byes[0];
		await select.selectOption(String(rest.id));
		await expect(card).toContainText('Resting · Round 1');
		await expect(card.getByText('Next match', { exact: true })).toBeVisible();
		await viewer.reload();
		await expect(select).toHaveValue(String(rest.id));
		await expect(card).toContainText('Resting · Round 1');
		const aside = viewer.getByRole('complementary', { name: 'Standings' });
		await expect(aside).toHaveCount(0);
		await expect(card).not.toContainText('Rank');
		const updated = page.waitForResponse(
			(r) => r.url().includes('/snapshot') && r.request().method() === 'PUT'
		);
		await scoreRound(page);
		expect(await snapshotRequestText((await updated).request())).not.toContain('"skill":');
		await expect(viewer.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible({
			timeout: 14000
		});
		await expect(card).not.toContainText('Resting · Round 1');
		const eye = page.getByRole('button', { name: 'Toggle scores', exact: true });
		if ((await eye.getAttribute('aria-pressed')) !== 'true') await eye.click();
		await page.getByRole('button', { name: 'Wins', exact: true }).click();
		await expect(aside).toContainText('16 active · Wins', { timeout: 14000 });
		await page.getByRole('button', { name: /Show All/ }).click();
		const hostRows = page.locator('#leaderboard-full tbody tr');
		await expect(hostRows).toHaveCount(16);
		const hostNames = await hostRows.locator('td:nth-child(2)').allTextContents();
		const viewerRows = aside.locator('div.grid');
		await expect(viewerRows).toHaveCount(16);
		expect(
			(await viewerRows.locator('span:nth-child(2)').allTextContents()).map((s) => s.trim())
		).toEqual(hostNames.map((s) => s.trim()));
		await expect(hostRows.last().locator('td:first-child span').first()).toHaveText('9');
		await select.selectOption({ label: hostNames[15].trim() });
		await expect(card).toContainText('Rank 9');
		await healthy(viewer);
		await eye.click();
		await expect(aside).toHaveCount(0, { timeout: 14000 });
		await expect(card).not.toContainText('Rank');
		await viewer.getByText('Tournament options', { exact: true }).click();
		await viewer.getByRole('button', { name: 'Open editable copy' }).click();
		await expect(viewer.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible();
		const copy = await viewer.evaluate(() => localStorage.getItem('tournament-state'));
		expect(copy).toBeTruthy();
		expect(copy).not.toContain('"skill":');
		// A different share code on the same device starts without a followed player.
		const other = await page.request.post(new URL('/api/tournament-sessions', page.url()).href, {
			data: { snapshot: shared.snapshot }
		});
		expect(other.status()).toBe(201);
		const secondCode = (await other.json()).shareCode;
		await viewer.goto(new URL('/tournament/session/?code=' + secondCode, page.url()).href);
		await expect(select).toHaveValue('');
		await viewer.goto(url);
		await expect(select).toHaveValue(
			String(state.players.find((p: { name: string }) => p.name === hostNames[15].trim()).id)
		);
		await eye.click();
		await expect(card).toContainText('Rank 9', { timeout: 14000 });
	} finally {
		await context.close();
	}
});

test('booking preview and QR lead a mobile player into Follow me', async ({
	page,
	browser
}, testInfo) => {
	await page.goto('/tournament/generator');
	await players(page, ['Ada', 'Bo', 'Cia', 'Dan', 'Eva', 'Flo', 'Gia', 'Han']);
	const preview = page.getByRole('region', { name: 'Booking preview' });
	await expect(preview).toContainText('7 matches per player');
	await expect(preview).toContainText('7 rounds');
	const booking = preview.getByRole('spinbutton', { name: 'Booking length (min)' });
	await booking.fill('90');
	await expect(preview).toContainText('Over booking by 15 min.');
	await preview.getByRole('spinbutton', { name: 'Minutes per round' }).fill('12');
	await expect(preview).toContainText('Fits with 6 min to spare.');
	await booking.fill('84');
	await expect(preview).toContainText('Fits exactly.');
	await page.reload();
	await expect(preview).toContainText('Fits exactly.');
	await healthy(page);
	await start(page);
	const actual = await page.evaluate(() => {
		const draw = JSON.parse(localStorage.getItem('tournament-state')!);
		return {
			rounds: draw.allRounds.length,
			games: draw.players.map(
				(p: { id: string }) =>
					draw.allRounds.filter(
						(round: { byes: { id: string }[] }) => !round.byes.some((bye) => bye.id === p.id)
					).length
			)
		};
	});
	expect(actual).toEqual({ rounds: 7, games: Array(8).fill(7) });
	const qr = page.getByRole('button', { name: 'Show QR code' });
	await qr.click();
	const dialog = page.getByRole('dialog', { name: 'Scan to follow your matches' });
	const image = dialog.getByRole('img', { name: 'QR code to open Follow me' });
	await expect(image).toBeVisible();
	await healthy(page);
	await image.evaluate((img: HTMLImageElement) => img.decode());
	await expect(image).toBeInViewport({ ratio: 0.99 });
	await page.screenshot({ path: testInfo.outputPath('follow-qr.png') });
	const url = (await dialog.getByRole('link', { name: 'Open Follow me' }).getAttribute('href'))!;
	expect(url).toMatch(/\/tournament\/session\/\?code=[A-Z0-9]+#follow-me$/);
	const player = await browser.newPage({
		viewport: { width: 320, height: 740 },
		isMobile: true,
		hasTouch: true
	});
	try {
		const doc = await player.goto(url);
		expect(doc?.status()).toBe(200);
		const follow = player.getByRole('combobox', { name: 'Follow me' });
		await expect(follow).toBeFocused();
		await follow.selectOption({ label: 'Ada' });
		await expect(player.getByRole('region', { name: 'Follow me' })).toContainText('Round 1');
		await healthy(player);
		await player.setViewportSize({ width: 1280, height: 800 });
		const plain = new URL(url);
		plain.hash = '';
		await player.goto(plain.href);
		await player.reload();
		const toggle = player.getByRole('button', { name: 'Follow me', exact: true });
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect(follow).toBeHidden();
		await toggle.click();
		await expect(follow.locator('option:checked')).toHaveText('Ada');
		await toggle.click();
		await player.setViewportSize({ width: 390, height: 844 });
		await expect(follow).toBeVisible();
		await expect(toggle).toBeHidden();
		await player.setViewportSize({ width: 1280, height: 800 });
		await expect(follow).toBeHidden();
		await player.goto(url);
		await expect(follow).toBeFocused();
	} finally {
		await player.close();
	}
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(qr).toBeFocused();
	await page.reload();
	await qr.click();
	await expect(dialog.getByRole('link', { name: 'Open Follow me' })).toHaveAttribute('href', url);
});
test('open rotation booking respects time and active courts on mobile', async ({ page }) => {
	await page.goto('/tournament/generator');
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await players(
		page,
		Array.from({ length: 13 }, (_, i) => 'Player ' + (i + 1))
	);
	const preview = page.getByRole('region', { name: 'Booking preview' });
	await expect(preview).toContainText('8 of 13 players');
	await preview.getByRole('spinbutton', { name: 'Booking length (min)' }).fill('90');
	await expect(preview).toContainText('6 full rounds fit · about 3–4 matches per player');
	await page.getByRole('button', { name: '1. Settings', exact: true }).click();
	await page.getByRole('button', { name: /Total Points/ }).click();
	await page.getByRole('option', { name: 'Timed', exact: true }).click();
	await expect(preview).toContainText('Timed round · 11 min');
	await expect(preview).toContainText('8 full rounds fit · about 4–5 matches per player');
	await start(page);
	expect(
		await page.evaluate(
			() => JSON.parse(localStorage.getItem('tournament-state')!).timer.remainingSeconds
		)
	).toBe(660);
});

test('QR player reports persist while the organizer is away and show the corrected score', async ({
	page,
	browser
}, info) => {
	await page.goto('/tournament/generator');
	await players(
		page,
		Array.from({ length: 13 }, (_, i) => 'Player ' + (i + 1))
	);
	await start(page);
	await page.getByRole('button', { name: 'Show QR code' }).click();
	const dialog = page.getByRole('dialog');
	const url = (await dialog.getByRole('link', { name: 'Open Follow me' }).getAttribute('href'))!;
	const qrImage = dialog.getByRole('img', { name: 'QR code to open Follow me' });
	await qrImage.evaluate((image: HTMLImageElement) => image.decode());
	await expect(qrImage).toBeInViewport({ ratio: 0.99 });
	await page.screenshot({ path: info.outputPath('report-qr.png') });
	const activeUrl = page.url();
	const round = await page.evaluate(
		() => JSON.parse(localStorage.getItem('tournament-state')!).schedule[0]
	);
	await page.goto('about:blank');
	const mobile = await browser.newPage({
		viewport: { width: 320, height: 740 },
		isMobile: true,
		hasTouch: true
	});
	try {
		expect((await mobile.goto(url))?.status()).toBe(200);
		const follow = mobile.getByRole('region', { name: 'Follow me' });
		const select = follow.getByRole('combobox');
		const form = mobile.getByRole('form', { name: 'Report your result' });
		await expect(form).toHaveCount(0);
		await select.selectOption(String(round.byes[0].id));
		await expect(follow).toContainText('Resting');
		await expect(mobile.getByRole('button', { name: 'Minimal', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		const courts = mobile.getByRole('button', { name: 'Court view', exact: true });
		await courts.click();
		await expect(mobile.locator('article .padel-court')).toHaveCount(round.matches.length);
		await expect(form).toHaveCount(0);
		await select.selectOption(String(round.matches[0].team2[0].id));
		await form.getByRole('textbox').first().fill('16');
		await expect(form.getByRole('textbox').nth(1)).toHaveValue('8');
		await mobile.getByRole('button', { name: 'Minimal', exact: true }).click();
		await expect(follow.getByRole('textbox').first()).toHaveValue('16');
		await courts.click();
		await expect(mobile.locator('article#my-match').getByRole('textbox').first()).toHaveValue('16');
		await expect(mobile.locator('article:not(#my-match)').getByRole('textbox')).toHaveCount(0);
		await healthy(mobile);
		await mobile.route('**/reports', (route) => route.abort(), { times: 1 });
		await form.getByRole('button', { name: 'Submit result' }).click();
		await expect(form.getByRole('alert')).toContainText('Try again when online');
		await expect(form.getByRole('textbox').first()).toHaveValue('16');
		await form.getByRole('button', { name: 'Submit result' }).click();
		await expect(mobile.locator('#my-match')).toContainText('16 – 8');
		await mobile.reload();
		await expect(courts).toHaveAttribute('aria-pressed', 'true');
		await expect(mobile.locator('#my-match')).toContainText('16 – 8');
		await mobile.getByRole('button', { name: 'Minimal', exact: true }).click();
		await expect(follow).toContainText('16 – 8');
		await expect(mobile.locator('article.spectator-match').first().locator('strong')).toHaveText([
			'16',
			'8'
		]);
		await select.selectOption(String(round.matches[0].team1[0].id));
		await expect(follow).toContainText('16 – 8');
		await expect(form).toHaveCount(0);
		await page.goto(activeUrl);
		await expect(page.getByRole('button', { name: 'Minimal', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await page.getByRole('button', { name: 'Court view', exact: true }).click();
		await expect(page.locator('.match-sheet .padel-court')).toHaveCount(round.matches.length);
		await healthy(page);
		const hostScore = page.getByRole('textbox', {
			name: 'Round 1 match 1 team 1 score',
			exact: true
		});
		await expect(hostScore).toHaveValue('16', { timeout: 14000 });
		await hostScore.fill('14');
		await hostScore.press('Tab');
		await expect(follow).toContainText('14 – 10', { timeout: 14000 });
		await mobile.reload();
		await expect(follow).toContainText('14 – 10');
		await expect(form).toHaveCount(0);
		await scoreRound(page);
		await expect(mobile.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible({
			timeout: 14000
		});
	} finally {
		await mobile.close();
	}
});

for (const format of ['bracket', 'winners-court'])
	for (const courtView of [false, true])
		test(
			format +
				' accepts a player report and organizer correction on mobile in ' +
				(courtView ? 'Court view' : 'Minimal'),
			async ({ page, browser }) => {
				await page.goto('/tournament/' + format);
				await players(page, ['Ada', 'Bo', 'Cia', 'Dan']);
				await start(page, format === 'bracket' ? 'Generate Bracket' : 'Start Winners Court');
				await page.getByRole('button', { name: 'Show QR code' }).click();
				const dialog = page.getByRole('dialog');
				const url = (await dialog
					.getByRole('link', { name: 'Open Follow me' })
					.getAttribute('href'))!;
				await dialog.getByRole('button', { name: 'Close' }).click();
				const mobile = await browser.newPage({
					viewport: { width: 320, height: 740 },
					isMobile: true,
					hasTouch: true
				});
				try {
					await mobile.goto(url);
					if (courtView) {
						await page.getByRole('button', { name: 'Court view', exact: true }).click();
						await mobile.getByRole('button', { name: 'Court view', exact: true }).click();
					}
					const follow = mobile.getByRole('region', { name: 'Follow me' });
					await follow.getByRole('combobox').selectOption({ label: 'Ada' });
					const form = mobile.getByRole('form');
					if (format === 'bracket') {
						await form.getByRole('textbox').first().fill('6');
						await form.getByRole('textbox').nth(1).fill('6');
						await form.getByRole('button').click();
						await expect(form.getByRole('alert')).toContainText('require a winner');
						await form.getByRole('textbox').nth(1).fill('4');
						await form.getByRole('button').click();
						await expect(page.getByRole('spinbutton').first()).toHaveValue('6', { timeout: 14000 });
						await page.getByRole('spinbutton').first().fill('2');
						if (courtView)
							await expect(
								mobile.locator('.padel-court').first().locator('strong').first()
							).toHaveText('2', { timeout: 14000 });
						else
							await expect(mobile.getByRole('spinbutton').first()).toHaveValue('2', {
								timeout: 14000
							});
					} else {
						await form.getByRole('radio').first().check();
						await form.getByRole('button').click();
						const winner = page.getByRole('button', { name: /^Team 1/ }).first();
						await expect(winner).toHaveAttribute('aria-pressed', 'true', { timeout: 14000 });
						await page
							.getByRole('button', { name: /^Team 2/ })
							.first()
							.click();

						if (courtView)
							await expect(
								mobile.locator('#my-match .court-half').nth(1).locator('strong')
							).toHaveText('Won', { timeout: 14000 });
						else
							await expect(mobile.getByRole('button', { name: /^Team 2/ }).first()).toHaveAttribute(
								'aria-pressed',
								'true',
								{ timeout: 14000 }
							);
					}
					await healthy(mobile);
				} finally {
					await mobile.close();
				}
			}
		);

for (const view of ['Minimal', 'Court view']) {
	test(`mobile spectator safeguards in ${view}`, async ({ page, context }) => {
		await page.goto('/tournament/generator');
		await players(
			page,
			Array.from({ length: 13 }, (_, i) => 'Player ' + (i + 1))
		);
		await start(page);
		const created = page.waitForResponse(
			(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
		);
		await page.getByRole('button', { name: 'Share link', exact: true }).click();
		const shared = await (await created).json();
		await page.goto('/tournament/session/?code=' + shared.shareCode + '#follow-me');
		const select = page.getByRole('combobox', { name: 'Follow me' });
		await page.getByRole('button', { name: view, exact: true }).click();
		const state = shared.snapshot.state;
		const resting = state.schedule[0].byes[0];
		await select.selectOption(String(resting.id));
		const card = page.getByRole('region', { name: 'Follow me' });
		await expect(card).toContainText('Resting · Round 1');
		type Fixture = { court: number; team1: (typeof resting)[]; team2: (typeof resting)[] };
		const fixtures = state.allRounds
			.slice(1)
			.flatMap((round: { number: number; matches: Fixture[] }) =>
				round.matches.map((match) => ({ ...match, number: round.number }))
			);
		const next = fixtures.find((m: Fixture) =>
			[...m.team1, ...m.team2].some((p) => p.id === resting.id)
		);
		const [team, against] = next.team1.some((p: typeof resting) => p.id === resting.id)
			? [next.team1, next.team2]
			: [next.team2, next.team1];
		await expect(card.getByText('Next match', { exact: true })).toBeVisible();
		await expect(card).toContainText(`Round ${next.number} · Court ${next.court}`);
		await expect(card).toContainText(
			'With ' + team.find((p: typeof resting) => p.id !== resting.id).name
		);
		await expect(card).toContainText(
			'Against ' + against.map((p: typeof resting) => p.name).join(' / ')
		);
		const aside = page.getByRole('complementary', { name: 'Standings' });
		await expect(aside).toHaveCount(0);
		await expect(page.getByText('Participants', { exact: true })).toHaveCount(0);
		const current = state.schedule[0].matches[0].team1[0];
		await select.selectOption(String(current.id));
		const draft = page
			.getByRole('form', { name: 'Report your result' })
			.getByRole('textbox')
			.first();
		await draft.fill('13');
		await context.setOffline(true);
		await expect(page.getByText('Reconnecting…', { exact: true })).toBeVisible({ timeout: 16000 });
		await expect(page.getByRole('status').filter({ hasText: 'Reconnecting' })).toContainText(
			/received at .*\d/
		);
		await expect(page.getByText('Reconnecting…', { exact: true })).toBeInViewport();
		await expect(page.getByText('Last known round', { exact: true })).toBeVisible();
		await expect(draft).toHaveValue('13');
		await context.setOffline(false);
		await expect(page.getByText('Now playing', { exact: true })).toBeVisible({ timeout: 12000 });
		await expect(page.getByText('Reconnecting…', { exact: true })).toBeHidden();
		await expect(draft).toHaveValue('13');
		await expect(aside).toHaveCount(0);
		const action = page.getByRole('button', { name: 'Open editable copy' });
		await expect(action).toBeHidden();
		await page.getByText('Tournament options', { exact: true }).click();
		const localSave = () => page.evaluate(() => localStorage.getItem('tournament-state'));
		const before = await localSave();
		await action.click();
		const dialog = page.getByRole('dialog', { name: 'Replace local tournament?' });
		await expect(dialog).toContainText('Americano tournament');
		await healthy(page);
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toBeHidden();
		expect(await localSave()).toBe(before);
		await action.click();
		await dialog.getByRole('button', { name: 'Replace with copy' }).click();
		await expect(page).toHaveURL(/\/tournament\/generator\/?$/);
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Round 1', exact: true })).toBeVisible();
		const copy = JSON.parse((await localSave())!);
		expect(copy.tournamentId).not.toBe(JSON.parse(before!).tournamentId);
		expect(copy.players).toHaveLength(state.players.length);
		expect(copy.players).toMatchObject(state.players);
		await healthy(page);
	});
}

test('hall TV shows live rounds, rotates courts and restores the player view', async ({
	page,
	browser
}) => {
	test.setTimeout(60000);
	await page.goto('/tournament/generator');
	await players(
		page,
		Array.from({ length: 20 }, (_, i) => 'Player ' + (i + 1))
	);
	await page.getByRole('button', { name: '1. Settings', exact: true }).click();
	for (let i = 0; i < 3; i++)
		await page.getByRole('button', { name: 'Increase courts', exact: true }).click();
	await start(page);
	const created = page.waitForResponse(
		(r) => r.url().endsWith('/tournament-sessions') && r.request().method() === 'POST'
	);
	await page.getByRole('button', { name: 'Share link', exact: true }).click();
	const { shareCode } = await (await created).json();
	const tv = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
	try {
		await tv.goto(new URL('/tournament/session/?code=' + shareCode + '&view=tv', page.url()).href);
		const board = tv.getByRole('region', { name: 'TV scoreboard' });
		await expect(board.locator('.padel-court')).toHaveCount(4);
		await expect(board.getByRole('heading', { name: 'Court 4' })).toBeInViewport({ ratio: 1 });
		await expect(board.locator('.padel-court').last()).toBeInViewport({ ratio: 0.99 });
		await expect(board.getByRole('heading', { name: 'Court 5' })).toBeVisible({ timeout: 16000 });
		await board.getByRole('button', { name: 'Pause rotation' }).click();
		await board.getByRole('button', { name: 'Next courts' }).click();
		await expect(board.getByRole('heading', { name: 'Court 1' })).toBeVisible();
		await board.getByRole('button', { name: 'Fullscreen', exact: true }).click();
		await expect(board.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible();
		const court = board.locator('article').first();
		await court.getByRole('button', { name: 'Report result' }).click();
		const report = tv.getByRole('dialog', { name: 'Court 1' });
		await expect(report.getByRole('textbox')).toHaveCount(0);
		const roster = report.getByRole('group', { name: 'Choose your name or team' });
		await expect(roster.getByRole('button')).toHaveCount(4);
		await roster.getByRole('button').nth(2).click();
		await expect(report.locator('.court-half').nth(1)).toContainText('Your team');
		const fields = report.getByRole('textbox');
		await fields.first().fill('0');
		await expect(fields.nth(1)).toHaveValue('24');
		await expect(report).toContainText('Not submitted');
		await report.getByRole('button', { name: 'Submit result' }).click();
		await expect(report.getByRole('status')).toContainText('0 – 24');
		await report.getByRole('button', { name: 'Close', exact: true }).click();
		await expect(court.locator('.score strong')).toHaveText(['0', '24'], { timeout: 14000 });
		await expect(court.getByRole('button', { name: 'Report result' })).toHaveCount(0);
		const hostScore = page.getByRole('textbox', {
			name: 'Round 1 match 1 team 1 score',
			exact: true
		});
		await expect(hostScore).toHaveValue('0', { timeout: 14000 });
		await hostScore.fill('11');
		await hostScore.press('Tab');
		await expect(court.locator('.score strong')).toHaveText(['11', '13'], { timeout: 14000 });
		await board.getByRole('button', { name: 'Exit fullscreen' }).click();
		await scoreRound(page);
		await expect(board.getByRole('heading', { name: 'Round 2', exact: true })).toBeVisible({
			timeout: 14000
		});
		await expect(tv.getByRole('complementary', { name: 'Standings' })).toHaveCount(0);
		await board.getByRole('link', { name: 'Player view' }).click();
		await expect(tv.getByRole('combobox', { name: 'Follow me' })).toBeVisible();
	} finally {
		await tv.close();
	}
});

test('organizer decides a shared qualification place and reopens the semifinal draw', async ({
	page
}) => {
	test.setTimeout(90000);
	await page.goto('/tournament/division');
	await players(page, ['Team A', 'Team B', 'Team C', 'Team D', 'Team E']);
	await start(page, 'Generate Division Schedule');
	for (let round = 0; round < 10; round++) await scoreRound(page, '12', '12');
	const group = page.getByRole('group', { name: /Choose 4 of the 5 tied teams/ });
	await expect(group).toBeVisible();
	const confirm = page.getByRole('button', { name: 'Confirm qualifiers and start semifinals' });
	await expect(confirm).toBeDisabled();
	for (const name of ['Team B', 'Team C', 'Team D', 'Team E'])
		await group.getByRole('checkbox', { name, exact: true }).check();
	await confirm.click();
	await expect(page.getByRole('heading', { name: 'Semifinal', exact: true })).toBeVisible();
	await page.reload();
	await scoreRound(page);
	await scoreRound(page);
	await expect(page.getByRole('heading', { name: 'Final', exact: true })).toBeVisible();
	const ids = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('tournament-state-division')!)
			.schedule.filter((r: any) => r.name === 'Semifinal')
			.flatMap((r: any) => r.matches.flatMap((m: any) => [m.team1[0].name, m.team2[0].name]))
	);
	expect(ids.sort()).toEqual(['Team B', 'Team C', 'Team D', 'Team E']);
	await scoreRound(page);
	await finish(page);
});

test('fixed-pair booking identifies who cannot play before the start', async ({ page }) => {
	await page.goto('/tournament/generator');
	await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
	await players(page, ['Ada', 'Bo', 'Cia', 'Dan', 'Eva']);
	const preview = page.getByRole('region', { name: 'Booking preview' });
	await preview.getByRole('spinbutton', { name: 'Booking length (min)' }).fill('180');
	for (const [i, [a, b]] of [
		['Ada', 'Bo'],
		['Cia', 'Dan']
	].entries()) {
		await page
			.getByRole('button', { name: i ? 'Add Pair' : 'Add Fixed Pair', exact: true })
			.click();
		await page.getByRole('button', { name: /Select Player 1/ }).click();
		await page.getByRole('option', { name: a, exact: true }).click();
		await page.getByRole('button', { name: /Select Player 2/ }).click();
		await page.getByRole('option', { name: b, exact: true }).click();
		await page.getByRole('button', { name: 'Confirm Pair', exact: true }).click();
		await expect(preview).toContainText(i ? '0–12' : '8–12');
	}
	await expect(preview).toContainText('No match available for Eva');
	await preview.getByText('Matches within the booking', { exact: true }).click();
	await expect(preview.getByRole('listitem').filter({ hasText: 'Eva' })).toContainText('0');
	const generate = page.getByRole('button', { name: 'Generate Match Schedule', exact: true });
	await expect(generate).toBeDisabled();
	await preview.getByRole('spinbutton', { name: 'Booking length (min)' }).fill('');
	await expect(preview).toContainText('No match available for Eva');
	await expect(generate).toBeDisabled();
	await page.getByRole('button', { name: 'Remove pair Cia and Dan', exact: true }).click();
	await expect(generate).toBeEnabled();
	await start(page);
	await healthy(page);
});

for (const [count, expectedRange] of [
	[13, '3–4'],
	[23, '2–3']
] as const)
	test(`booked Americano counts match the started draw for ${count} players`, async ({ page }) => {
		await page.goto('/tournament/generator');
		await players(
			page,
			Array.from({ length: count }, (_, i) => 'Player ' + (i + 1))
		);
		const preview = page.getByRole('region', { name: 'Booking preview' });
		await preview.getByRole('spinbutton', { name: 'Booking length (min)' }).fill('90');
		await expect(preview).toContainText(expectedRange + ' matches per player within the booking');
		await preview.getByText('Matches within the booking', { exact: true }).click();
		const expected = await preview
			.getByRole('listitem')
			.evaluateAll((rows) =>
				rows.map((row) => [
					row.firstElementChild?.textContent,
					Number(row.lastElementChild?.textContent)
				])
			);
		await start(page);
		const actual = await page.evaluate(() => {
			const draw = JSON.parse(localStorage.getItem('tournament-state')!);
			return draw.players.map((p: { id: string; name: string }) => [
				p.name,
				draw.allRounds
					.slice(0, 6)
					.filter((r: { byes: { id: string }[] }) => !r.byes.some((b) => b.id === p.id)).length
			]);
		});
		expect(actual).toEqual(expected);
	});

test('a short booking and an optional match goal still allow a playable start', async ({
	page
}) => {
	await page.goto('/tournament/generator');
	await players(
		page,
		Array.from({ length: 8 }, (_, i) => 'Player ' + (i + 1))
	);
	const preview = page.getByRole('region', { name: 'Booking preview' });
	const goal = preview.getByRole('spinbutton', { name: /Minimum matches per player/ });
	const length = preview.getByRole('spinbutton', { name: 'Booking length (min)' });
	await goal.fill('3');
	await length.fill('30');
	await expect(preview).toContainText('1 more round is needed beyond the booking');
	await page.reload();
	await expect(goal).toHaveValue('3');
	await length.fill('45');
	await expect(preview).toContainText('Fits within the booking');
	await goal.fill('9');
	await expect(preview).toContainText('guarantees 7 matches per player');
	await goal.fill('');
	await expect(preview.getByText(/The goal is higher/)).toHaveCount(0);
	await length.fill('1');
	await expect(preview).toContainText('0 full rounds fit');
	await start(page);
});
