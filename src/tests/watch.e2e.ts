import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { openPage } from './e2e-helpers.js';

// The overview's previews are inert; these are the full examples, with `onopen` and the stars.
for (const name of ['ReviewCard', 'RatingInput']) {
	test(`the ${name} example passes axe in both themes`, async ({ page }) => {
		await openPage(page, `/components/${name}`);
		const example = page.locator(`[data-demo-ready="${name}"]`);
		await expect(example).toBeVisible();
		if (name === 'ReviewCard')
			await expect(
				example.getByRole('button', { name: /^Read the full review, / }).first()
			).toBeVisible();
		for (const mode of ['dark', 'light']) {
			if (mode === 'light')
				await page.getByRole('button', { name: 'Switch to light mode' }).click();
			await expect(page.locator('.atmo').first()).toHaveClass(new RegExp(`\\b${mode}\\b`));
			// Colours fade between themes: measure them once they have settled.
			await expect
				.poll(() =>
					page.evaluate(async () => {
						const fading = () =>
							document.getAnimations().filter((animation) => animation instanceof CSSTransition);
						await Promise.allSettled(fading().map((animation) => animation.finished));
						return fading().length;
					})
				)
				.toBe(0);
			expect(
				(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
					.violations
			).toEqual([]);
		}
	});
}
