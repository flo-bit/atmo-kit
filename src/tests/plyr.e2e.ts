import { expect, test } from '@playwright/test';
import { openPage } from './e2e-helpers.js';
import { playback873, track873 } from './plyr-873.js';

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

for (const broken of [false, true])
	test(`873 uses local WAV transport with ${broken ? 'browser failure fallback' : 'native playback'}`, async ({
		page
	}) => {
		// Replace the source before the browser sees a remote URL. Intercept every
		// HTTPS request too, including the metadata and fallback frame.
		await page.addInitScript((broken) => {
			const descriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src')!;
			const assigned: string[] = [];
			Object.defineProperty(window, 'assignedSources', { value: assigned });
			Object.defineProperty(HTMLMediaElement.prototype, 'src', {
				...descriptor,
				set(value: string) {
					assigned.push(value);
					const bytes = new Uint8Array(44 + 8000 * 5);
					const wav = new DataView(bytes.buffer);
					const write = (offset: number, text: string) =>
						bytes.set(new TextEncoder().encode(text), offset);
					write(0, 'RIFF');
					wav.setUint32(4, bytes.length - 8, true);
					write(8, 'WAVEfmt ');
					wav.setUint32(16, 16, true);
					wav.setUint16(20, 1, true);
					wav.setUint16(22, 1, true);
					wav.setUint32(24, 8000, true);
					wav.setUint32(28, 8000, true);
					wav.setUint16(32, 1, true);
					wav.setUint16(34, 8, true);
					write(36, 'data');
					wav.setUint32(40, bytes.length - 44, true);
					bytes.fill(128, 44);
					const local = URL.createObjectURL(new Blob(broken ? [] : [bytes], { type: 'audio/wav' }));
					descriptor.set!.call(this, local);
				}
			});
		}, broken);
		const requests: string[] = [];
		await page.route(/^https:/, (route) => {
			const { pathname } = new URL(route.request().url());
			requests.push(pathname);
			const headers = { 'Access-Control-Allow-Origin': '*' };
			if (pathname.endsWith('.getTrack')) return route.fulfill({ headers, json: track873 });
			if (pathname.endsWith('.getPlayback')) return route.fulfill({ headers, json: playback873 });
			if (pathname === `/embed/track/${track873.id}`)
				return route.fulfill({ contentType: 'text/html', body: 'Provider fixture' });
			return route.abort();
		});
		await openPage(page, '/plyr');
		const assigned = () => page.evaluate(() => Reflect.get(window, 'assignedSources'));
		await page.getByLabel('Public plyr.fm link').fill('https://plyr.fm/track/873');
		await page.getByRole('button', { name: 'Load', exact: true }).click();
		const play = page.getByRole('button', { name: 'Play Changes' });
		await expect(play).toBeVisible();
		expect(await assigned()).toEqual([]);
		expect(requests).toEqual(['/xrpc/fm.plyr.unspecced.getTrack']);
		await play.click();
		if (broken) {
			await expect(page.getByRole('alert')).toContainText('Playback failed');
			await page.getByRole('button', { name: 'Load plyr.fm player' }).click();
			await expect(page.frameLocator('iframe').getByText('Provider fixture')).toBeVisible();
			await expect(page.getByRole('link', { name: 'Open on plyr.fm' })).toHaveAttribute(
				'href',
				'https://plyr.fm/track/873'
			);
		} else {
			const seek = page.getByRole('slider', { name: 'Seek Changes' });
			await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(0);
			await page.getByRole('button', { name: 'Pause Changes' }).click();
			await expect(play).toBeVisible();
			await expect(page.locator('iframe')).toHaveCount(0);
		}
		expect(await assigned()).toEqual([playback873.availability.delivery.url]);
		expect(requests.slice(1)).toEqual([
			'/xrpc/fm.plyr.unspecced.getPlayback',
			...(broken ? [`/embed/track/${track873.id}`] : [])
		]);
	});

test('unsupported legacy delivery offers the resolved provider embed without attempting native media', async ({
	page
}) => {
	const { id } = track873;
	const unsupported = structuredClone(playback873);
	unsupported.availability.delivery.url = 'https://example.org/audio/ef4d9ebb9d5fc975.wav';
	const headers = { 'Access-Control-Allow-Origin': '*' };
	const paths: string[] = [];
	await page.route(/^https:/, (route) => {
		const path = new URL(route.request().url()).pathname;
		paths.push(path);
		if (path.endsWith('.getTrack'))
			return route.fulfill({
				headers,
				json: track873
			});
		if (path.endsWith('.getPlayback'))
			return route.fulfill({
				headers,
				json: unsupported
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

test('a provider-only queue row cannot retry but another track stays selectable', async ({
	page
}) => {
	const headers = { 'Access-Control-Allow-Origin': '*' };
	const playlist = 'https://plyr.fm/playlist/pls_abcdefghijklmnopqrstuvwx.abc';
	const next = {
		...track873,
		id: track873.id + 'b',
		record: { ...track873.record, uri: track873.record.uri + 'b' },
		metadata: { ...track873.metadata, title: 'Second' }
	};
	const tracks = [track873, next];
	const requests: string[] = [];
	await page.route(/^https:/, (route) => {
		const { pathname, searchParams } = new URL(route.request().url());
		if (pathname.endsWith('.getPlaylist'))
			return route.fulfill({
				headers,
				json: {
					object: 'playlist',
					record: { uri: 'at://did:plc:abcdefghijklmnopqrstuvwx/fm.plyr.list/abc' },
					metadata: { name: 'Mixed' },
					members: tracks.map((track) => ({ availability: 'available', track }))
				}
			});
		const song = tracks.find((t) => t.record.uri === searchParams.get('uri'));
		if (pathname.endsWith('.getPlayback') && song) {
			requests.push(song.id);
			const response = structuredClone(playback873);
			response.record = song.record;
			response.track_id = song.id;
			response.availability.delivery.url = 'https://example.org/unsupported.wav';
			return route.fulfill({ headers, json: response });
		}
		return route.abort();
	});
	await openPage(page, '/plyr');
	await page.getByLabel('Public plyr.fm link').fill(playlist);
	await page.getByRole('button', { name: 'Load', exact: true }).click();
	await page.getByRole('button', { name: 'Play Changes by eurocity.band' }).click();
	const first = page.getByRole('button', {
		name: 'Changes by eurocity.band requires the plyr.fm player'
	});
	await expect(first).toBeDisabled();
	await first.evaluate((button) => (button as HTMLButtonElement).click());
	await page.getByRole('button', { name: 'Play Second by eurocity.band' }).click();
	await expect(
		page.getByRole('button', { name: 'Second by eurocity.band requires the plyr.fm player' })
	).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Play Changes by eurocity.band' })).toBeEnabled();
	expect(requests).toEqual([track873.id, next.id]);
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
		const cover = dialog.locator('.artwork img');
		await expect(cover).toHaveAttribute('src', /^\/(?!\/)/);
		await expect
			.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
			.toBeGreaterThan(0);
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
