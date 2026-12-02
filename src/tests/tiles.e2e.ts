import { expect, test, type Page } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

// TilePlayer with a local stand-in for a tile (src/playground/tile-fixture.ts): nested
// sandboxed frames that can do to the page what a real tile can.
const FIXTURE = '/components/fixtures/tile';

declare global {
	interface Window {
		tileFixture: { push(count: number): Promise<void>; scroll(): Promise<void>; remove(): void };
	}
}

/** Opens the fixture from another page, so that one press of Back leaves it. */
async function open(page: Page, query = '') {
	await openPage(page, '/components/Badge');
	await page.goto(`${FIXTURE}${query}`);
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true');
}
async function play(page: Page) {
	await page.getByRole('button', { name: /^Play / }).click();
	await expect(page.locator('[data-tile] iframe')).toBeVisible();
	await expect(page.getByRole('status')).toHaveCount(0);
}
const stopButton = (page: Page) => page.getByRole('button', { name: 'Stop mini-app' });
const onFixture = (page: Page) => new URL(page.url()).pathname === FIXTURE;
/** Presses of Back until the fixture page is left. One is right. */
async function backsToLeave(page: Page) {
	let presses = 0;
	while (onFixture(page) && presses < 10) {
		await page.goBack({ timeout: 2000 }).catch(() => {});
		await page.waitForTimeout(300);
		presses++;
	}
	return presses;
}
/** The history has settled when the player's own entry is gone. */
const settled = (page: Page) =>
	expect
		.poll(() => page.evaluate(() => 'atmo-kit:tile' in (history.state ?? {})), { timeout: 4000 })
		.toBe(false);

test.describe('the history, when a tile adds entries of its own', () => {
	test('in place: Stop leaves no dead Back presses behind', async ({ page }) => {
		await open(page);
		await play(page);
		await page.evaluate(() => window.tileFixture.push(3));
		await stopButton(page).click();
		await expect(page.locator('[data-tile] iframe')).toHaveCount(0);
		await page.waitForTimeout(500);
		expect(onFixture(page)).toBe(true);
		expect(await backsToLeave(page)).toBe(1);
	});

	test('over the page: Stop steps back past the tile’s entries and the player’s own', async ({
		page
	}) => {
		await open(page);
		await play(page);
		await page.evaluate(() => window.tileFixture.push(2));
		await page.getByRole('button', { name: 'Full screen' }).click();
		await expect(page.locator('dialog:modal')).toBeVisible();
		await page.evaluate(() => window.tileFixture.push(3));
		await stopButton(page).click();
		await settled(page);
		await page.waitForTimeout(300);
		expect(onFixture(page)).toBe(true);
		expect(await backsToLeave(page)).toBe(1);
	});

	test('over the page: the next Back is not swallowed and follows no link', async ({ page }) => {
		await open(page);
		await play(page);
		await page.getByRole('button', { name: 'Full screen' }).click();
		await page.evaluate(() => window.tileFixture.push(3));
		await stopButton(page).click();
		await settled(page);
		await page.waitForTimeout(300);
		await page.goBack();
		// Back leaves, to where the user came from: not to the author's profile.
		await expect(page).toHaveURL(/\/components\/Badge$/);
	});

	test('the author link in the bar is followed at once, and Back returns to the page', async ({
		page
	}) => {
		await open(page);
		await play(page);
		await page.getByRole('button', { name: 'Full screen' }).click();
		await page.evaluate(() => window.tileFixture.push(3));
		await page.locator('dialog a[data-tile-author]').click();
		await expect(page).toHaveURL(/\/components\/Button$/);
		await page.goBack();
		await expect(page).toHaveURL(new RegExp(`${FIXTURE}$`));
		await expect(page.getByRole('button', { name: /^Play / })).toBeVisible();
		expect(await backsToLeave(page)).toBe(1);
	});

	test('Back closes a tile over the page that added nothing, and stops it', async ({ page }) => {
		await open(page, '?presentation=fullscreen');
		await play(page);
		await expect(page.locator('dialog:modal')).toBeVisible();
		await page.goBack();
		await expect(page.locator('[data-tile] iframe')).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Play / })).toBeFocused();
		expect(onFixture(page)).toBe(true);
		expect(await backsToLeave(page)).toBe(1);
	});

	test('expanding and putting back leaves the history as it was', async ({ page }) => {
		await open(page);
		await play(page);
		await page.getByRole('button', { name: 'Full screen' }).click();
		await page.getByRole('button', { name: 'Show in post' }).click();
		await settled(page);
		// Still running, in the post, and the same frame.
		await expect(page.locator('[data-tile] iframe')).toBeVisible();
		await expect(page.locator('dialog:modal')).toHaveCount(0);
		// The entry it went back from is ahead now, as after any Back; Forward to it does nothing.
		await page.goForward();
		await expect(page.locator('[data-tile] iframe')).toBeVisible();
		await expect(page.locator('dialog:modal')).toHaveCount(0);
		await page.goBack();
		await stopButton(page).click();
		await page.waitForTimeout(300);
		expect(onFixture(page)).toBe(true);
		expect(await backsToLeave(page)).toBe(1);
	});

	test('a player removed while over the page takes its entry with it', async ({ page }) => {
		await open(page, '?presentation=fullscreen');
		await play(page);
		await page.evaluate(() => window.tileFixture.push(2));
		await page.evaluate(() => window.tileFixture.remove());
		await expect(page.locator('[data-tile]')).toHaveCount(0);
		await settled(page);
		await page.waitForTimeout(300);
		// The page scrolls again, and one Back leaves.
		expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
		expect(await backsToLeave(page)).toBe(1);
	});

	test('a link followed while a tile runs is not undone', async ({ page }) => {
		await open(page);
		await play(page);
		await page.evaluate(() => window.tileFixture.push(3));
		await page.getByRole('link', { name: 'Elsewhere' }).click();
		await expect(page).toHaveURL(/\/components\/Badge$/);
		await page.waitForTimeout(1200);
		await expect(page).toHaveURL(/\/components\/Badge$/);
	});
});
