import { expect, test } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

// MapLibre is over a megabyte of script. The example event has no coordinates, so nothing
// its page fetches may be MapLibre: not as a dev module, and not inside a built chunk.
test('an event without coordinates does not fetch the map', async ({ page }) => {
	const scripts: Promise<string | null>[] = [];
	page.on('response', (response) => {
		if (response.request().resourceType() !== 'script') return;
		const url = response.url();
		scripts.push(
			response.text().then(
				(body) => (/maplibre/i.test(url) || body.includes('maplibregl-canvas') ? url : null),
				() => null
			)
		);
	});

	await openPage(page, '/components/EventView');
	const example = page.frameLocator('iframe').locator('[data-demo-ready="EventView"]');
	await expect(example.getByRole('heading', { name: 'Small web, big ideas' })).toBeVisible();
	await expect(example.getByText('Location:')).toHaveCount(0);
	await page.waitForLoadState('load');

	expect(scripts.length).toBeGreaterThan(0);
	expect((await Promise.all(scripts)).filter(Boolean)).toEqual([]);
});
