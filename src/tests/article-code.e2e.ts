import { expect, test } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

test('code is highlighted while written, in the colours of the reading view', async ({ page }) => {
	await openPage(page, '/examples');
	const section = page.locator('section[aria-labelledby=article-text-heading]');
	const keyword = section.locator('[data-code-block] .hljs-keyword').first();
	await expect(keyword).toHaveText('export');
	const color = () => keyword.evaluate((element) => getComputedStyle(element).color);
	// GitHub's dark theme, then its light one (darkened to 4.5:1 contrast).
	expect(await color()).toBe('rgb(255, 123, 114)');
	await page.getByRole('button', { name: 'Switch to light mode' }).click();
	await expect.poll(color).toBe('rgb(190, 51, 65)');
	await expect(section.getByRole('combobox', { name: 'Language' })).toHaveValue('typescript');

	// A page link: an app route in the editor, a chip when reading; the text keeps the URI.
	await expect(section.locator('[contenteditable] a', { hasText: 'project plan' })).toHaveAttribute(
		'href',
		'#page-plan'
	);
	await expect(section.locator('a.inline-flex', { hasText: 'project plan' })).toHaveAttribute(
		'href',
		'#page-plan'
	);
	await expect(section.locator('a[href^="at:"]')).toHaveCount(0);
});
