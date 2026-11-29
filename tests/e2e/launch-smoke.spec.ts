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
});

declare global {
	interface Window {
		__getConsoleErrors: () => string[];
	}
}
