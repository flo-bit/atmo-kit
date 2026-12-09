import { expect, test, type Locator } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

const FIXTURE = '/components/fixtures/composer-scroll';
const scrollArea = (scope: Locator) => scope.locator('[data-composer-scroll]');
const overscroll = (area: Locator) => area.evaluate((e) => getComputedStyle(e).overscrollBehaviorY);

test('the wheel over an inline composer scrolls the page', async ({ page }) => {
	await openPage(page, FIXTURE);
	const editor = page.getByTestId('inline').getByRole('textbox', { name: 'Post text' });
	await editor.scrollIntoViewIfNeeded();
	const box = (await editor.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const before = await page.evaluate(() => scrollY);
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 200);
});

test('composers in the page do not contain scroll', async ({ page }) => {
	await openPage(page, FIXTURE);
	expect(await overscroll(scrollArea(page.getByTestId('inline')))).toBe('auto');
	expect(await overscroll(scrollArea(page.getByTestId('default')))).toBe('auto');
});

test('a capped inline composer scrolls itself, then the page', async ({ page }) => {
	await openPage(page, FIXTURE);
	const area = scrollArea(page.getByTestId('capped'));
	await area.scrollIntoViewIfNeeded();
	expect(await area.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
	const box = (await area.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const before = await page.evaluate(() => scrollY);
	await page.mouse.wheel(0, 100);
	await expect.poll(() => area.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
	expect(await page.evaluate(() => scrollY)).toBe(before);
	// At its end, the wheel goes on to the page.
	await area.evaluate((e) => (e.scrollTop = e.scrollHeight));
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 200);
});

test('the dialog composer contains scroll', async ({ page }) => {
	await openPage(page, FIXTURE);
	await page.getByRole('button', { name: 'New post' }).click();
	const dialog = page.getByRole('dialog');
	const editor = dialog.getByRole('textbox', { name: 'Post text' });
	await expect(editor).toBeVisible();
	expect(await overscroll(scrollArea(dialog))).toBe('contain');
	const box = (await editor.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const before = await page.evaluate(() => scrollY);
	await page.mouse.wheel(0, 300);
	await page.waitForTimeout(300);
	expect(await page.evaluate(() => scrollY)).toBe(before);
});
