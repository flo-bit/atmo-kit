import { expect, test } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

const FIXTURE = '/components/fixtures/composer-scroll';

test('the wheel over an inline composer scrolls the page', async ({ page }) => {
	await openPage(page, FIXTURE);
	const editor = page.getByTestId('inline').getByRole('textbox', { name: 'Post text' });
	await editor.scrollIntoViewIfNeeded();
	const box = (await editor.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const before = await page.evaluate(() => scrollY);
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 200);
	await page.screenshot({ path: 'test-results/composer-scroll-inline.png' });
});

test('a capped inline composer scrolls itself, then the page', async ({ page }) => {
	await openPage(page, FIXTURE);
	const area = page.getByTestId('capped').locator('.overflow-y-auto').first();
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

test('the wheel over the dialog composer does not scroll the page', async ({ page }) => {
	await openPage(page, FIXTURE);
	await page.getByRole('button', { name: 'New post' }).click();
	const editor = page.getByRole('dialog').getByRole('textbox', { name: 'Post text' });
	await expect(editor).toBeVisible();
	const box = (await editor.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	const before = await page.evaluate(() => scrollY);
	await page.mouse.wheel(0, 300);
	await page.waitForTimeout(300);
	expect(await page.evaluate(() => scrollY)).toBe(before);
	await page.screenshot({ path: 'test-results/composer-scroll-dialog.png' });
});
