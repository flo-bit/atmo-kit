import { expect, test } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

test('metadata, native policy and iframe are separate user decisions', async ({ page }) => {
	const paths: string[] = [];
	const headers = { 'Access-Control-Allow-Origin': '*' };

	const id = 'trk_abcdefghijklmnopqrstuvwx.abc';
	const record = { uri: 'at://did:plc:abcdefghijklmnopqrstuvwx/fm.plyr.track/abc', cid: 'sample' };
	await page.route(/^https:\/\//, (route) => {
		const path = new URL(route.request().url()).pathname;
		paths.push(path);
		if (path.endsWith('.getTrack'))
			return route.fulfill({
				headers,
				json: {
					object: 'track',
					id,
					record,
					metadata: { title: 'Fixture' },
					access: { visibility: 'public', in_discovery: true, gate: null, space_uri: null },
					moderation: { self_labels: [], account_labels: [], operator_labels: [] }
				}
			});
		if (path.endsWith('.getPlayback'))
			return route.fulfill({
				headers,
				json: { object: 'playback', record, availability: { status: 'gated' } }
			});
		return route.fulfill({ contentType: 'text/html', body: 'Offline frame' });
	});
	await openPage(page, '/plyr');
	await page.getByLabel('Public plyr.fm link').fill(`https://plyr.fm/track/${id}`);
	expect(paths).toEqual([]);
	await page.getByRole('button', { name: 'Load', exact: true }).click();
	const play = page.getByRole('button', { name: 'Play Fixture' });
	await expect(play).toBeVisible();
	await page.getByRole('button', { name: 'Expand Fixture' }).click();
	const dialog = page.getByRole('dialog', { name: 'Fixture' });
	await expect(dialog.locator('span.cover')).toBeVisible();
	await expect(dialog.locator('img')).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Close dialog' }).click();
	expect(paths).toEqual(['/xrpc/fm.plyr.unspecced.getTrack']);
	await play.click();
	await expect(page.getByRole('alert')).toContainText('Playback failed');
	expect(paths).toEqual([
		'/xrpc/fm.plyr.unspecced.getTrack',
		'/xrpc/fm.plyr.unspecced.getPlayback'
	]);
	await page.getByRole('button', { name: 'Load plyr.fm player' }).click();
	await expect(page.frameLocator('iframe').getByText('Offline frame')).toBeVisible();
	expect(paths.at(-1)).toBe(`/embed/track/${id}`);
	await page.getByRole('button', { name: 'Play Understory', exact: true }).click();
	await expect(page.locator('iframe')).toHaveCount(0);
});

test('legacy 873 offers the resolved provider embed without attempting native media', async ({
	page
}) => {
	const id = 'trk_tebyc5u5qafmrqdmdmdgbb6c.3mjd6uzs5h722';
	const record = {
		uri: 'at://did:plc:tebyc5u5qafmrqdmdmdgbb6c/fm.plyr.track/3mjd6uzs5h722',
		cid: 'fixture'
	};
	const headers = { 'Access-Control-Allow-Origin': '*' };
	const paths: string[] = [];
	await page.route(/^https:/, (route) => {
		const path = new URL(route.request().url()).pathname;
		paths.push(path);
		if (path.endsWith('.getTrack'))
			return route.fulfill({
				headers,
				json: {
					object: 'track',
					id,
					legacy_id: 873,
					record,
					metadata: { title: 'Changes', artist_name: 'eurocity.band' },
					access: { visibility: 'public', in_discovery: true, gate: null, space_uri: null },
					moderation: { self_labels: [], account_labels: [], operator_labels: [] }
				}
			});
		if (path.endsWith('.getPlayback'))
			return route.fulfill({
				headers,
				json: {
					object: 'playback',
					record,
					authorization: { status: 'granted' },
					availability: {
						status: 'available',
						delivery: {
							source: 'authored_record',
							integrity: 'unverified',
							media_type: 'wav',
							url: 'https://audio.plyr.fm/audio/fixture.wav'
						}
					}
				}
			});
		return route.fulfill({ contentType: 'text/html', body: 'Provider fixture' });
	});
	await openPage(page, '/plyr');
	await page.getByLabel('Public plyr.fm link').fill('https://plyr.fm/track/873');
	await page.getByRole('button', { name: 'Load', exact: true }).click();
	await page.getByRole('button', { name: 'Play Changes' }).click();
	await expect(page.getByRole('status')).toContainText('needs the plyr.fm player');
	await expect(page.getByRole('alert')).toHaveCount(0);
	const link = page.getByRole('link', { name: 'Open on plyr.fm' });
	await expect(link).toHaveAttribute('href', 'https://plyr.fm/track/873');
	expect(paths).toEqual([
		'/xrpc/fm.plyr.unspecced.getTrack',
		'/xrpc/fm.plyr.unspecced.getPlayback'
	]);
	await page.getByRole('button', { name: 'Load plyr.fm player' }).click();
	await expect(page.frameLocator('iframe').getByText('Provider fixture')).toBeVisible();
	await expect(link).toHaveAttribute('href', 'https://plyr.fm/track/873');
	expect(paths.slice(2)).toEqual([`/embed/track/${id}`]);
});

test('expanded collections fill the dialog and scroll only the queue', async ({ page }) => {
	await page.setViewportSize({ width: 720, height: 320 });
	await openPage(page, '/plyr');
	const trigger = page.getByRole('button', { name: 'Expand Field notes' });
	await trigger.click();
	const dialog = page.getByRole('dialog', { name: 'Field notes' });
	const close = dialog.getByRole('button', { name: 'Close dialog' });
	await expect(close).toBeFocused();
	expect(await dialog.locator('.surface').boundingBox()).toEqual(await dialog.boundingBox());
	const seek = dialog.getByRole('slider');
	const before = await seek.boundingBox();
	const queue = dialog.locator('.queue');
	await queue.evaluate((el) => (el.scrollTop = el.scrollHeight));
	expect(await queue.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	expect(await seek.boundingBox()).toEqual(before);
	await expect(seek).toBeInViewport({ ratio: 1 });
	await expect(dialog.locator('.sleeve')).toBeInViewport({ ratio: 1 });
	await close.click();
	await expect(trigger).toBeFocused();
});

for (const width of [1280, 390])
	test(`local music handoff and dialog at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		const remote: string[] = [];
		await page.route(/^https:\/\//, (route) => {
			remote.push(route.request().url());
			return route.abort();
		});
		await page.addInitScript(() => {
			const media: HTMLMediaElement[] = [];
			const play = HTMLMediaElement.prototype.play;
			HTMLMediaElement.prototype.play = function () {
				if (!media.includes(this)) media.push(this);
				return play.call(this);
			};
			Object.defineProperty(window, 'playingCount', {
				get: () => media.filter((audio) => !audio.paused).length
			});
		});
		await openPage(page, '/plyr');
		const tracks = page.getByRole('region', { name: 'Tracks' });
		const play = tracks.getByRole('button', { name: 'Play Sea Glass' }).first();
		await play.click();
		const seek = tracks.getByRole('slider', { name: 'Seek Sea Glass' }).first();
		await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(0);
		await tracks.getByRole('button', { name: 'Expand Sea Glass' }).first().click();
		const dialog = page.getByRole('dialog', { name: 'Sea Glass' });
		await expect(dialog.locator('.artwork')).toBeVisible();
		await dialog.getByRole('button', { name: 'Pause Sea Glass' }).click();
		await dialog.getByRole('slider').press('Home');
		await dialog.getByRole('slider').press('ArrowRight');
		await expect(seek).toHaveValue('0.1');
		await dialog.getByRole('button', { name: 'Play Sea Glass' }).click();
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
		await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(0.1);
		await tracks.getByRole('button', { name: 'Play Understory' }).click();
		await expect(tracks.getByRole('button', { name: 'Pause Understory' })).toBeVisible();
		await expect(play).toBeVisible();
		expect(await page.evaluate(() => Reflect.get(window, 'playingCount'))).toBe(1);
		const list = page.getByRole('region', { name: 'Collections' });
		await list.getByRole('button', { name: 'Play Understory by Moss Radio' }).click();
		const next = list.getByRole('slider', { name: 'Seek Understory' });
		await expect(next).toBeEnabled();
		await next.press('End');
		await expect(
			list.getByRole('button', { name: 'Pause After Hours', exact: true })
		).toBeVisible();
		await list.getByRole('button', { name: 'Pause After Hours', exact: true }).click();
		expect(await page.evaluate(() => Reflect.get(window, 'playingCount'))).toBe(0);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
		expect(remote).toEqual([]);
	});
