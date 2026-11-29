import { expect, test, type Page } from '@playwright/test';

const routes = [
	'/',
	'/tournament',
	'/tournament/generator',
	'/tournament/division',
	'/tournament/winners-court',
	'/tournament/bracket',
	'/tournament/history',
	'/support',
	'/privacy',
	'/terms'
];

async function expectHealthyPage(page: Page) {
	await expect(page.locator('body')).toBeVisible();
	const bodyText = (await page.locator('body').innerText()).toLowerCase();
	expect(bodyText).not.toContain('undefined');
	expect(bodyText).not.toContain('nan');
	expect(bodyText).not.toContain('internal server error');

	const hasHorizontalOverflow = await page.evaluate(
		() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2
	);
	expect(hasHorizontalOverflow).toBe(false);
}

test.describe('launch smoke', () => {
	test.beforeEach(async ({ page }) => {
		const errors: string[] = [];
		page.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});
		page.on('pageerror', (error) => errors.push(error.message));
		await page.exposeFunction('__getConsoleErrors', () => errors);
	});

	for (const route of routes) {
		test(`renders ${route}`, async ({ page }) => {
			await page.goto(route);
			await expectHealthyPage(page);
			const errors = await page.evaluate(async () => window.__getConsoleErrors());
			expect(errors).toEqual([]);
		});
	}

	test('tournament mode pages expose expected setup controls', async ({ page }) => {
		await page.goto('/tournament/generator');
		await expect(page.getByRole('button', { name: 'Americano', exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Mexicano', exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Generate Match Schedule' })).toBeDisabled();
		await expect(
			page.getByText('At least 4 players are required. Current count: 0.')
		).toBeVisible();

		await page.goto('/tournament/division');
		await expect(page.getByText('Tournament setup', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Generate Division Schedule' })).toBeDisabled();

		await page.goto('/tournament/winners-court');
		await expect(page.getByText('Tournament setup', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Start Winners Court' })).toBeDisabled();

		await page.goto('/tournament/bracket');
		await expect(page.getByText('Tournament setup', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Generate Bracket' })).toBeDisabled();
	});

	test('landing format rules explorer hands off selected rules to setup routes', async ({
		page
	}) => {
		await page.goto('/');
		const explorer = page.getByRole('region', { name: 'Game mode settings explorer' });

		// Switch through all 5 tabs and verify panel updates
		await explorer.getByRole('tab', { name: 'Mexicano' }).click();
		await explorer.getByRole('button', { name: /Timed/ }).click();
		await explorer.getByRole('button', { name: 'No repeats', exact: true }).click();
		await explorer.getByRole('button', { name: '1&3 vs 2&4', exact: true }).click();
		await explorer.getByRole('link', { name: 'Open Mexicano' }).click();

		await expect(page).toHaveURL(/\/tournament\/generator\/?$/);
		await expect(page.getByRole('button', { name: 'Mexicano', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(page.locator('#scoring-mode-value')).toHaveText('Timed');
		await expect(page.locator('#max-repeats-value')).toHaveText('No repeats');
		await expect(page.locator('#pairing-style-value')).toHaveText('1&3 vs 2&4');

		// Americano scoring + skill balance off handoff
		await page.goto('/');
		await explorer.getByRole('tab', { name: 'Americano' }).click();
		await explorer.getByRole('button', { name: /Race to/ }).click();
		await explorer.getByRole('button', { name: 'Balance by skill level (1–10)' }).click();
		await explorer.getByRole('link', { name: 'Open Americano' }).click();

		await expect(page).toHaveURL(/\/tournament\/generator\/?$/);
		await expect(page.locator('#scoring-mode-value')).toHaveText('Race to');
		await expect(page.getByRole('switch', { name: 'Balance by skill level' })).toHaveAttribute(
			'aria-checked',
			'false'
		);

		// Winners Court Twist Mode handoff
		await page.goto('/');
		await explorer.getByRole('tab', { name: 'Winners Court' }).click();
		await explorer.getByRole('button', { name: 'Keep Partners', exact: true }).click();
		await explorer.getByRole('link', { name: 'Open Winners Court' }).click();

		await expect(page).toHaveURL(/\/tournament\/winners-court\/?$/);
		await expect(
			page.getByRole('switch', { name: 'Split partners after each round' })
		).toHaveAttribute('aria-checked', 'false');

		// Division Scoring + Tiebreaker handoff
		await page.goto('/');
		await explorer.getByRole('tab', { name: 'Division' }).click();
		await explorer.getByRole('button', { name: /Race to/ }).click();
		await explorer.getByRole('button', { name: 'Most Won', exact: true }).click();
		await explorer.getByRole('link', { name: 'Open Division' }).click();

		await expect(page).toHaveURL(/\/tournament\/division\/?$/);
		await expect(page.locator('#div-scoring-mode')).toHaveValue('race');
		await expect(page.locator('#div-tiebreaker')).toHaveValue('most_won');
	});

	test('hero preview cycles game modes and generator topbar separates all modes clearly', async ({
		page
	}, testInfo) => {
		await page.goto('/');
		const preview = page.getByRole('region', { name: 'Animated game mode previews' });
		await expect(preview).toBeVisible();

		await preview.getByRole('tab', { name: 'Division' }).click();
		await preview.getByRole('button', { name: 'Champion', exact: true }).click();
		await expect(preview.locator('.champion-box.crowned')).toContainText('Alex / Mika');
		await expect(preview.locator('.bracket-slot.eliminated')).toHaveCount(3);

		await preview.getByRole('tab', { name: 'Winners Court' }).click();
		await expect(preview.getByText('Court 1 · Top Court')).toBeVisible();

		await preview.getByRole('tab', { name: 'Mexicano' }).click();
		await preview.getByRole('button', { name: 'Seeded draw', exact: true }).click();
		await expect(preview.getByText('Court 1 · #1 & #4 vs #2 & #3')).toBeVisible();

		await preview.getByRole('button', { name: 'Play preview' }).click();
		await expect(preview.getByRole('button', { name: 'Pause preview' })).toBeVisible();

		if (testInfo.project.name === 'desktop') {
			await expect(
				page.locator('header').getByRole('link', { name: 'Open tournament', exact: true })
			).toBeVisible();
		}

		// Generator topbar checks
		await page.goto('/tournament/generator/');
		if (testInfo.project.name === 'desktop') {
			await expect(
				page.locator('header').getByRole('link', { name: 'Open tournament', exact: true })
			).toHaveCount(0);
		}
		const modeNav = page.getByRole('navigation', { name: 'Tournament sections' });
		await expect(modeNav.getByRole('link', { name: 'Americano' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(modeNav.getByRole('link', { name: 'History' })).toHaveCount(0);

		await modeNav.getByRole('link', { name: 'Mexicano' }).click();
		await expect(modeNav.getByRole('link', { name: 'Mexicano' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(page.getByRole('button', { name: 'Mexicano', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
	});

	test('CourtsidePreview animates step progress and switches across all 4 modes', async ({
		page
	}) => {
		await page.goto('/');
		const preview = page.getByRole('region', { name: 'Animated game mode previews' });
		await expect(preview).toBeVisible();

		// Active step renders a running left-to-right progress fill that freezes on pause
		const round1Btn = preview.getByRole('button', { name: 'Round 1', exact: true });
		const round2Btn = preview.getByRole('button', { name: 'Round 2', exact: true });
		await expect(round1Btn).toHaveAttribute('aria-pressed', 'true');
		const activeFill = preview.locator('.step-btn.active .step-fill');
		await expect(activeFill).toBeVisible();
		const animInfo = await activeFill.evaluate((el) => {
			const cs = getComputedStyle(el);
			return { name: cs.animationName, playState: cs.animationPlayState };
		});
		expect(animInfo.name).toContain('step-fill');
		expect(animInfo.playState).toBe('running');

		await preview.getByRole('button', { name: 'Pause preview' }).click();
		await expect(activeFill).toHaveClass(/paused/);
		const pausedPlayState = await activeFill.evaluate(
			(el) => getComputedStyle(el).animationPlayState
		);
		expect(pausedPlayState).toBe('paused');

		await preview.getByRole('button', { name: 'Play preview' }).click();
		await expect(round2Btn).toHaveAttribute('aria-pressed', 'true', { timeout: 4500 });
		await expect(round1Btn).toHaveClass(/done/);

		// Switching across all 4 modes updates the sliding tab indicator and stage content
		const indicator = preview.locator('.console-tab-indicator');
		const indicatorPositions: string[] = [];
		const modeChecks = [
			{ tab: 'Division', expectedText: 'Division Playoffs' },
			{ tab: 'Winners Court', expectedText: 'Court 1 · Top Court' },
			{ tab: 'Mexicano', expectedText: 'Mexicano · Round 1' },
			{ tab: 'Americano', expectedText: 'Americano · Round 1' }
		] as const;

		for (const { tab, expectedText } of modeChecks) {
			await preview.getByRole('tab', { name: tab }).click();
			await expect(preview.getByText(expectedText)).toBeVisible();
			const transform = await indicator.evaluate((el) => el.style.transform);
			expect(transform).toMatch(/translateX\(/);
			indicatorPositions.push(transform);
		}
		expect(new Set(indicatorPositions).size).toBe(4);
		await expectHealthyPage(page);
	});

	test('Generator allows freer court selection, updates Mode Explainer, and opens help dialogs', async ({
		page
	}) => {
		await page.goto('/tournament/generator/');

		// Mode Explainer box starts on Americano and updates for Mexicano & Team Mexicano
		await expect(
			page.getByText('Social round-robin where every player partners with everyone else')
		).toBeVisible();
		await page.getByRole('button', { name: 'Mexicano', exact: true }).click();
		await expect(
			page.getByText('Dynamic round-by-round matchmaking that pairs players by live standings')
		).toBeVisible();
		await page.getByRole('switch', { name: 'Team Mexicano' }).click();
		await expect(
			page.getByText('Fixed pairs face dynamically matched opponents based on live team standings')
		).toBeVisible();

		// Switch back to solo Americano for 4-per-court capacity checks
		await page.getByRole('switch', { name: 'Team Mexicano' }).click();
		await page.getByRole('button', { name: 'Americano', exact: true }).click();

		// Freer court selection works even at 0 players (default 2 -> 3) and shows inline `!` notice
		const incCourts = page.getByRole('button', { name: 'Increase courts', exact: true });
		const decCourts = page.getByRole('button', { name: 'Decrease courts', exact: true });
		await expect(incCourts).toBeEnabled();
		await incCourts.click();
		await expect(
			page.getByRole('status').filter({ hasText: 'No players added yet. 3 courts need 12 players' })
		).toBeVisible();

		// Add 5 players in Step 2, then check insufficient-court warning and fair rest notice
		await page.getByRole('button', { name: '2. Players', exact: true }).click();
		const playerInput = page.getByRole('textbox', { name: 'Player name' });
		for (const name of ['Alice', 'Bob', 'Cara', 'Dan', 'Eli']) {
			await playerInput.fill(name);
			await playerInput.press('Enter');
		}
		await page.getByRole('button', { name: '1. Settings', exact: true }).click();
		await expect(
			page
				.getByRole('status')
				.filter({
					hasText:
						'5 players isn’t enough for 3 full courts (5/12 needed) — 1 court will be active, with 1 player sitting out per round, rotated fairly by the algorithm.'
				})
		).toBeVisible();

		await decCourts.click();
		await decCourts.click();
		await expect(
			page
				.getByRole('status')
				.filter({
					hasText:
						'4 of 5 players play each round on 1 court; 1 player will sit out per round, rotated fairly by our algorithm'
				})
		).toBeVisible();

		// Clicking a compact `?` HelpButton opens and closes the help dialog
		await page.getByRole('button', { name: 'Help: Court Settings' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('heading', { name: 'Court Settings' })).toBeVisible();
		await expect(dialog.getByText('Number of Courts (1–16)')).toBeVisible();
		await dialog.getByRole('button', { name: 'Close help' }).click();
		await expect(dialog).toHaveCount(0);
	});

	test('SEO metadata, canonical link, OpenGraph tags, and JSON-LD render on / and /tournament/generator/', async ({
		page
	}) => {
		const targets = [
			{
				route: '/',
				expectedCanonical: 'https://padelcompanion.se/',
				expectedTypes: ['WebSite', 'WebApplication', 'SoftwareApplication', 'FAQPage']
			},
			{
				route: '/tournament/generator/',
				expectedCanonical: 'https://padelcompanion.se/tournament/generator/',
				expectedTypes: ['BreadcrumbList', 'WebApplication']
			}
		];

		for (const { route, expectedCanonical, expectedTypes } of targets) {
			await page.goto(route);
			await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
				'href',
				expectedCanonical
			);
			await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
				'content',
				expectedCanonical
			);
			await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'website');
			const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
			const ogDesc = await page.locator('meta[property="og:description"]').getAttribute('content');
			const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
			expect(ogTitle?.trim().length).toBeGreaterThan(10);
			expect(ogDesc?.trim().length).toBeGreaterThan(20);
			expect(ogImage).toBe('https://padelcompanion.se/assets/app-icon.jpeg');
			await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
				'content',
				'summary_large_image'
			);

			const jsonLdScripts = await page
				.locator('script[type="application/ld+json"]')
				.allTextContents();
			expect(jsonLdScripts.length).toBeGreaterThanOrEqual(1);
			const parsed = jsonLdScripts.flatMap((raw) => {
				const data = JSON.parse(raw);
				return Array.isArray(data) ? data : [data];
			});
			for (const entry of parsed) {
				expect(entry['@context']).toBe('https://schema.org');
			}
			const types = parsed.map((entry) => entry['@type']);
			for (const expectedType of expectedTypes) {
				expect(types).toContain(expectedType);
			}
		}
	});
});

declare global {
	interface Window {
		__getConsoleErrors: () => string[];
	}
}
