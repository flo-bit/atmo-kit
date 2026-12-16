import { devices, expect, test } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

test('sticker example coats every material, adds spot foil and stays inside a phone', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.setViewportSize({ width: 390, height: 844 });
	await openPage(page, '/components/Sticker');
	const example = page.locator('[data-demo-ready="Sticker"]');
	// Matte without tilt stays a plain image: the hero plus eleven coated finishes.
	await expect(example.locator('[data-sticker-layer][data-painted]')).toHaveCount(12);
	await expect(example.locator('img')).toHaveCount(13);
	const hero = example.locator('[data-sticker-layer]').first();
	// Sum the colour and read one pixel outside the star's outline.
	const sample = () =>
		hero.evaluate((canvas: HTMLCanvasElement) => {
			const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
			let sum = 0;
			for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
			return { corner: data[11], sum };
		});
	const before = await sample();
	expect(before.corner).toBe(0);
	expect(before.sum).toBeGreaterThan(0);
	await page.getByRole('checkbox', { name: 'Gold outline' }).check();
	await expect.poll(async () => (await sample()).sum).not.toBe(before.sum);
	expect((await sample()).corner).toBe(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	expect(errors).toEqual([]);
});

test('material picker example changes the sticker', async ({ page }) => {
	await openPage(page, '/components/StickerMaterialPicker');
	const example = page.locator('[data-demo-ready="StickerMaterialPicker"]');
	await expect(example.getByRole('button', { name: 'Holo', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await example.getByRole('button', { name: 'Matte', exact: true }).click();
	// Matte with tilt still paints one frame, so the tilt has a layer to turn.
	await expect(example.locator('[data-sticker-layer][data-painted]')).toHaveCount(1);
	await example.getByRole('button', { name: 'Rose Gold', exact: true }).press('Enter');
	await expect(example.getByRole('button', { name: 'Rose Gold', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
});

test('sticker book example opens as a spread, turns, takes an edit and fits a phone', async ({
	page
}) => {
	const errors: string[] = [],
		external: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('request', (request) => {
		if (request.url().startsWith('http') && !request.url().startsWith('http://127.0.0.1:5190/'))
			external.push(request.url());
	});
	await openPage(page, '/components/StickerBook/preview?theme=light');
	const book = page.locator('[data-slot="sticker-book"]');
	await expect(book).toHaveAttribute('data-spread', '');
	const open = () =>
		page
			.locator('.leaf.left, .leaf.right, .leaf.only')
			.evaluateAll((leaves) => leaves.map((leaf) => (leaf as HTMLElement).dataset.bookPage));
	expect(await open()).toEqual(['0', '1']);
	// Every finish on the open pages is coated, and curled corners are drawn.
	await expect(page.locator('[data-book-page="0"] [data-sticker-layer][data-painted]')).toHaveCount(
		4
	);
	await expect(page.locator('[data-book-page="0"] [data-sticker-curl]')).toHaveCount(1);
	// The placement of a grant the fixture does not resolve is not drawn.
	await expect(page.locator('[data-book-page="0"] [data-sticker-spot]')).toHaveCount(4);
	// The example never bundles artwork: under automation it draws stand-ins, otherwise it
	// loads public records from the CDN.
	expect(
		await page
			.locator('[data-slot="sticker-book"] img')
			.evaluateAll((images) =>
				images.every((image) => (image as HTMLImageElement).src.startsWith('data:'))
			)
	).toBe(true);
	// No toolbar: the only persistent controls are the page edges and menus.
	await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
	await expect(page.getByRole('toolbar')).toHaveCount(0);

	await page.getByRole('button', { name: 'Next page' }).click();
	await expect.poll(open).toEqual(['2', '3']);
	await page.keyboard.press('ArrowLeft');
	await expect.poll(open).toEqual(['0', '1']);

	// Drag a sticker out of the pocket onto the right page, then take the edit back.
	const pocket = page.getByRole('region', { name: 'Pocket' });
	// Three placed favorites first, as shortcuts, then the four loose stickers.
	const loose = pocket.locator('[data-sticker-pocket-item].liftable');
	await expect(pocket.locator('[data-sticker-pocket-item]')).toHaveCount(7);
	await expect(loose).toHaveCount(4);
	const from = (await loose.first().boundingBox())!;
	const to = (await page.locator('[data-book-page="1"]').boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(from.x + from.width / 2, from.y - 30, { steps: 3 });
	await page.mouse.move(to.x + to.width / 2, to.y + to.height * 0.8, { steps: 5 });
	await page.mouse.up();
	await expect(page.locator('[data-book-page="1"] [data-sticker-spot]')).toHaveCount(4);
	await expect(loose).toHaveCount(3);
	await expect(page.locator('[data-sticker-frame]')).toHaveCount(1);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.locator('[data-book-page="1"] [data-sticker-spot]')).toHaveCount(3);

	// Viewers get the same book without any way to change it.
	await page.getByRole('radio', { name: 'Viewing' }).click();
	await expect(page.getByRole('button', { name: /options/ })).toHaveCount(0);
	await expect(page.getByRole('textbox')).toHaveCount(0);
	await page.locator('[data-book-page="0"] [data-sticker-spot]').first().click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');

	await page.setViewportSize({ width: 390, height: 844 });
	await expect(book).not.toHaveAttribute('data-spread');
	expect(await open()).toEqual(['0']);
	await page.getByRole('button', { name: 'Next page' }).click();
	await expect.poll(open).toEqual(['1']);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	// The whole page is on screen above the pocket.
	const sheet = (await page.locator('[data-book-page="1"]').boundingBox())!;
	expect(sheet.x).toBeGreaterThanOrEqual(0);
	expect(sheet.x + sheet.width).toBeLessThanOrEqual(390);
	expect(sheet.width / sheet.height).toBeCloseTo(6 / 7, 1);
	expect(errors).toEqual([]);
	expect(external).toEqual([]);
});

// Touch through the browser's own input pipeline, so hit testing, touch-action, scrolling and
// pointer capture behave as on a phone. Synthetic pointer events would skip all of that.
test.describe('sticker book on a phone', () => {
	const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 13'];
	test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

	test('moves, places and returns stickers by touch without fighting scroll or page turns', async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await openPage(page, '/components/StickerBook/preview?theme=light');
		const cdp = await page.context().newCDPSession(page);
		const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
			cdp.send('Input.dispatchTouchEvent', {
				type,
				touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }]
			});
		type Point = { x: number; y: number };
		// `hold` keeps the finger down before it moves, as for a long press. `rest` keeps it
		// still at the end before it lifts, which makes the gesture a drag and not a flick.
		async function swipe(from: Point, to: Point, hold = 0, rest = 0) {
			await touch('touchStart', from.x, from.y);
			if (hold) await page.waitForTimeout(hold);
			for (let i = 1; i <= 12; i++) {
				await touch(
					'touchMove',
					from.x + ((to.x - from.x) * i) / 12,
					from.y + ((to.y - from.y) * i) / 12
				);
				await page.waitForTimeout(16);
			}
			if (rest) await page.waitForTimeout(rest);
			await touch('touchEnd');
		}
		const middle = async (selector: string, nth = 0) => {
			const box = (await page.locator(selector).nth(nth).boundingBox())!;
			return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		};
		const placed = page.locator('.leaf.only [data-sticker-spot]');
		const loose = page.locator('[data-sticker-pocket-item].liftable');
		const open = () => page.locator('.leaf.only').getAttribute('data-book-page');
		const scrolled = () => page.evaluate(() => Math.round(scrollY));
		// A swipe leaves the document coasting. Wait until it rests before going back up.
		async function top() {
			let last = -1;
			await expect
				.poll(async () => {
					const now = await scrolled(),
						rested = now === last;
					last = now;
					return rested;
				})
				.toBe(true);
			await page.evaluate(() => scrollTo(0, 0));
		}
		// The open page's emptiest point: touches there belong to the page, not to a sticker.
		const blank = () =>
			page.evaluate(() => {
				const paper = document.querySelector('.leaf.only')!.getBoundingClientRect();
				const boxes = [
					...document.querySelectorAll(
						'.leaf.only [data-sticker-spot], .leaf.only button, .leaf.only input'
					)
				].map((element) => element.getBoundingClientRect());
				let best = { far: -1, x: 0, y: 0 };
				for (let fx = 0.25; fx <= 0.75; fx += 0.05)
					for (let fy = 0.15; fy <= 0.9; fy += 0.05) {
						const x = paper.left + paper.width * fx,
							y = paper.top + paper.height * fy;
						const far = Math.min(
							...boxes.map((box) =>
								Math.hypot(
									Math.max(box.left - x, 0, x - box.right),
									Math.max(box.top - y, 0, y - box.bottom)
								)
							)
						);
						if (far > best.far) best = { far, x, y };
					}
				return best;
			});
		await expect(placed).toHaveCount(4);
		await expect(loose).toHaveCount(4);
		await expect(page.getByRole('radio', { name: 'Editing' })).toBeChecked();
		// Give the document somewhere to scroll.
		await page.evaluate(() => (document.body.style.minHeight = '220vh'));

		// A placed sticker follows the finger, in any direction, and the page stays where it is.
		const first = placed.first();
		const before = await first.getAttribute('style');
		let from = await middle('.leaf.only [data-sticker-spot]');
		await swipe(from, { x: from.x + 50, y: from.y - 70 });
		await expect(page.locator('[data-sticker-frame]')).toHaveCount(1);
		await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
		expect(await placed.last().getAttribute('style')).not.toBe(before);
		expect(await scrolled()).toBe(0);
		expect(await open()).toBe('0');
		await expect(page.locator('.leaf.only [data-holding]')).toHaveCount(0);

		// A long press brings up no image menu and selects no text.
		await page.evaluate(() =>
			addEventListener('contextmenu', (event) => {
				if (!event.defaultPrevented) document.body.dataset.menu = 'shown';
			})
		);
		from = await middle('.leaf.only [data-sticker-spot]');
		await touch('touchStart', from.x, from.y);
		await page.waitForTimeout(800);
		await touch('touchEnd');
		expect(await page.evaluate(() => document.body.dataset.menu ?? String(getSelection()))).toBe(
			''
		);

		// Out of the pocket with a drag upward, and with a long press.
		const sheet = await middle('.leaf.only');
		await swipe(await middle('[data-sticker-pocket-item].liftable'), {
			x: sheet.x + 30,
			y: sheet.y + 80
		});
		await expect(placed).toHaveCount(5);
		await expect(loose).toHaveCount(3);
		await swipe(
			await middle('[data-sticker-pocket-item].liftable'),
			{ x: sheet.x - 40, y: sheet.y },
			450
		);
		await expect(placed).toHaveCount(6);
		await expect(page.locator('[data-sticker-peel]')).toHaveCount(0);
		// Let go outside the book: it goes back where it came from.
		await swipe(await middle('[data-sticker-pocket-item].liftable'), { x: 30, y: 20 });
		await expect(page.locator('[data-sticker-peel]')).toHaveCount(0);
		await expect(loose).toHaveCount(2);
		// And a placed one back into the pocket.
		await swipe(
			await middle('.leaf.only [data-sticker-spot]', 5),
			await middle('[data-slot="sticker-pocket"]')
		);
		await expect(placed).toHaveCount(5);
		await expect(loose).toHaveCount(3);
		expect(await scrolled()).toBe(0);

		// Blank paper: up scrolls the document, sideways turns the page.
		let spot = await blank();
		expect(spot.far).toBeGreaterThan(20);
		await touch('touchStart', spot.x, spot.y);
		await touch('touchEnd');
		await expect(page.locator('[data-sticker-frame]')).toHaveCount(0);
		await swipe(spot, { x: spot.x, y: spot.y - 150 });
		await expect.poll(scrolled).toBeGreaterThan(60);
		expect(await open()).toBe('0');
		await top();
		spot = await blank();
		await swipe(spot, { x: spot.x - 200, y: spot.y });
		await expect.poll(open).toBe('1');
		await expect(page.locator('.stage')).not.toHaveAttribute('data-turning');
		// Back by a drag that comes to rest before the finger lifts. The turn above was a flick,
		// and the browser itself drops a tap that follows a flick within about 300ms, on any
		// page: a finger landing on a fling stops the fling and is not a click. The tap on
		// "Viewing" below must not depend on how long this turn took, so it follows a drag.
		spot = await blank();
		await swipe(spot, { x: spot.x + 200, y: spot.y }, 0, 150);
		await expect.poll(open).toBe('0');
		await expect(page.locator('.stage')).not.toHaveAttribute('data-turning');
		expect(await scrolled()).toBe(0);

		// A viewer's touches scroll and turn but never move anything.
		await page.getByRole('radio', { name: 'Viewing' }).tap();
		await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
		const still = await first.getAttribute('style');
		from = await middle('.leaf.only [data-sticker-spot]');
		await swipe(from, { x: from.x + 10, y: from.y - 150 });
		await expect.poll(scrolled).toBeGreaterThan(60);
		expect(await first.getAttribute('style')).toBe(still);
		await top();
		await swipe(await middle('[data-sticker-pocket-item]'), sheet, 450);
		await expect(page.locator('[data-sticker-peel]')).toHaveCount(0);
		await expect(placed).toHaveCount(5);
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await top();
		from = await middle('.leaf.only [data-sticker-spot]');
		await swipe({ x: Math.max(from.x, 240), y: from.y }, { x: 20, y: from.y });
		await expect.poll(open).toBe('1');
		expect(errors).toEqual([]);
	});
});
