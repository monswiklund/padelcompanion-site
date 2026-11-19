import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const pageErrors = new WeakMap<Page, string[]>();
const longName = 'Åsa-' + 'LångtSpelarnamn'.repeat(8) + ' 🎾';
async function healthy(page: Page) {
	await expect
		.poll(() =>
			page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			)
		)
		.toBeLessThanOrEqual(2);
	for (const dialog of await page.getByRole('dialog').all()) {
		if (!(await dialog.isVisible())) continue;
		const box = await dialog.boundingBox();
		if (!box) continue;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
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
	await page.getByRole('button', { name: /^Finish round \d+$/, exact: true }).click();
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
		await page.getByRole('searchbox').fill('no such tournament');
		await expect(page.getByRole('button', { name: 'Restore', exact: true })).toHaveCount(0);
		await page.getByRole('searchbox').fill('');
		await page.getByRole('button', { name: 'Restore', exact: true }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click();
		await expect(page.getByText('Tournament completed', { exact: true })).toBeVisible();
		await healthy(page);
	});
}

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
	const viewerContext = await browser.newContext({ viewport: { width: 320, height: 740 } });
	const viewer = await viewerContext.newPage();
	await viewer.goto(`/tournament/session/${first.shareCode}`);
	await expect(
		viewer.getByRole('button', { name: 'Open editable copy', exact: true })
	).toBeVisible();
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

test('preferences, clock, undo and late player dialogs', async ({ page }) => {
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan']);
	await start(page);
	await page.getByRole('button', { name: 'Start round clock', exact: true }).click();
	await page.getByRole('button', { name: 'Pause round clock', exact: true }).click();
	await page.getByRole('button', { name: 'Reset round clock', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'RESET CLOCK', exact: true }).click();
	await page.getByRole('button', { name: 'Display preferences', exact: true }).click();
	await healthy(page);
	await expect(page.getByText('Grid Configuration', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: '4', exact: true }).click();
	await expect
		.poll(() =>
			page
				.locator('.match-grid')
				.evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length)
		)
		.toBe(1);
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
		await expect(
			viewer.getByRole('button', { name: 'Open editable copy', exact: true })
		).toBeVisible();
		await healthy(viewer);
		if (format === 'bracket') {
			await expect(viewer.getByRole('spinbutton').first()).toBeVisible();
			await expect(viewer.getByRole('spinbutton').first()).toBeDisabled();
		} else {
			await expect(viewer.getByRole('button', { name: /^Team 1/ }).first()).toBeDisabled();
			await expect(viewer.getByRole('button', { name: /ADVANCE TO ROUND/ })).toHaveCount(0);
		}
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
	for (let round = 0; round < 12; round++) {
		if (!(await page.getByRole('button', { name: /^Finish round \d+$/ }).count())) break;
		await scoreRound(page);
	}
	await healthy(page);
	await finish(page);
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
	for (let i = 0; i < 4; i++)
		await page.getByRole('button', { name: 'Cycle division', exact: true }).nth(i).click();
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
	const lookup = '**/api/tournament-sessions/' + session.shareCode;
	await page.route(lookup, (route) => route.abort());
	await page.reload();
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
	await page.goto('/');
	await expect(
		page.locator('main').getByRole('link', { name: 'Create a tournament' })
	).toBeVisible();
	await page.goto('/tournament/generator');
	await players(page, ['Anna', 'Bo', 'Cia', 'Dan', 'Eva', 'Filip', 'Gina', 'Hugo']);
	await start(page);
	const sheets = page.locator('.match-sheet');
	expect(await sheets.count()).toBe(2);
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
