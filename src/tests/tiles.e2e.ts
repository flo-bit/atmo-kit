import { expect, test, type Page } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

// TilePlayer with a local stand-in for a tile (src/playground/tile-fixture.ts): nested
// sandboxed frames that can do to the page what a real tile can.
const FIXTURE = '/components/fixtures/tile';

declare global {
	interface Window {
		tileFixture: {
			push(count: number): Promise<void>;
			scroll(): Promise<void>;
			grab(): Promise<void>;
			listen(): void;
			received(): unknown[];
			remove(): void;
		};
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

test.describe('the bar of a tile in place', () => {
	for (const [name, viewport, top] of [
		['a phone', { width: 390, height: 844 }, 56],
		['a desktop', { width: 1280, height: 900 }, 0]
	] as const) {
		test(`stays on screen while any of the tile is, on ${name}`, async ({ page }) => {
			await page.setViewportSize(viewport);
			await open(page, `?above=300px${top ? `&top=${top}` : ''}`);
			await play(page);
			const bar = page.locator('[data-tile] dialog > header');
			const frame = page.locator('[data-tile] iframe');
			const measure = () =>
				page.evaluate(() => {
					const rect = (selector: string) =>
						document.querySelector(selector)!.getBoundingClientRect();
					const bar = rect('[data-tile] dialog > header');
					const frame = rect('[data-tile] iframe');
					const at = document.elementFromPoint(bar.left + 40, bar.top + bar.height / 2);
					return {
						barTop: Math.round(bar.top),
						barBottom: Math.round(bar.bottom),
						frameTop: Math.round(frame.top),
						frameBottom: Math.round(frame.bottom),
						// Nothing of the app's or the tile's lies over the bar.
						barOnTop: !!at?.closest('[data-tile] dialog > header')
					};
				});
			await expect(bar).toContainText('Mini-app by');
			// Scroll so that the frame's top is well above the window, with most of it in view.
			const frameTop = (await measure()).frameTop;
			await page.mouse.wheel(0, frameTop + 150);
			await expect.poll(async () => (await measure()).frameTop).toBeLessThan(top - 100);
			let now = await measure();
			expect(now.frameBottom).toBeGreaterThan(top + 100);
			expect(now.barTop).toBe(top);
			expect(now.barOnTop).toBe(true);
			await expect(bar.getByRole('button', { name: 'Stop mini-app' })).toBeInViewport();
			// Down to the last strip of the tile: the bar is still there with it.
			await page.mouse.wheel(0, now.frameBottom - top - 50);
			await expect.poll(async () => (await measure()).frameBottom).toBeLessThan(top + 60);
			now = await measure();
			expect(now.frameBottom).toBeGreaterThan(top);
			expect(now.barBottom).toBeGreaterThan(top);
			expect(now.barOnTop).toBe(true);
			await expect(frame).toBeAttached();
		});
	}
});

test.describe('a tile that scrolls the page', () => {
	/** A running tile with its top half in view, and the mouse resting on the page beside it. */
	async function ready(page: Page, query = '') {
		await page.setViewportSize({ width: 1280, height: 700 });
		await open(page, `?above=900px${query}`);
		await page.mouse.move(40, 300);
		await page.mouse.wheel(0, 500);
		await expect.poll(() => page.evaluate(() => scrollY)).toBe(500);
		await play(page);
		await page.mouse.move(40, 300);
		await page.waitForTimeout(300);
	}
	const top = (page: Page) => page.evaluate(() => Math.round(scrollY));

	test('unguarded, it moves the page: the fixture does what a tile can', async ({ page }) => {
		await ready(page, '&guard=off');
		const before = await top(page);
		await page.evaluate(() => window.tileFixture.scroll());
		await page.waitForTimeout(300);
		expect(Math.abs((await top(page)) - before)).toBeGreaterThan(100);
	});

	test('its move is taken back', async ({ page }) => {
		await ready(page);
		const before = await top(page);
		await page.evaluate(() => window.tileFixture.scroll());
		await page.waitForTimeout(300);
		expect(await top(page)).toBe(before);
		await expect(page.locator('[data-tile] iframe')).toBeVisible();
	});

	test('a second move right after one was taken back is taken back too', async ({ page }) => {
		await ready(page);
		const before = await top(page);
		await page.evaluate(() => window.tileFixture.scroll());
		await page.waitForTimeout(120);
		await page.evaluate(() => window.tileFixture.scroll());
		await page.waitForTimeout(300);
		expect(await top(page)).toBe(before);
	});

	test('the user’s own scrolling, and the page’s, are left alone', async ({ page }) => {
		await ready(page);
		await page.mouse.wheel(0, 200);
		await expect.poll(() => top(page)).toBe(700);
		await page.keyboard.press('PageDown');
		await expect.poll(() => top(page)).toBeGreaterThan(900);
		// Once the page has come to rest, what the page does itself.
		await page.waitForTimeout(800);
		await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }));
		await page.waitForTimeout(300);
		expect(await top(page)).toBe(400);
		await page.evaluate(() => document.querySelector('[data-tile]')!.scrollIntoView());
		await page.waitForTimeout(300);
		expect(await top(page)).toBeGreaterThan(800);
		await expect(page.locator('[data-tile] iframe')).toBeVisible();
	});

	test('one that keeps pulling the page back against the user is stopped', async ({ page }) => {
		await ready(page);
		for (let pull = 0; pull < 5; pull++) {
			if (!(await page.locator('[data-tile] iframe').count())) break;
			await page.mouse.wheel(0, -60);
			await page.waitForTimeout(150);
			await page.evaluate(() => window.tileFixture.scroll()).catch(() => {});
			await page.waitForTimeout(250);
		}
		await expect(page.locator('[data-tile] iframe')).toHaveCount(0);
		await expect(page.getByRole('alert')).toHaveText('Stopped: it kept moving the page.');
	});

	test('with only the gate, a move stands and a press right after it is not taken', async ({
		page
	}) => {
		await ready(page, '&guard=gate');
		const before = await top(page);
		await page.evaluate(() => window.tileFixture.scroll());
		await page.waitForTimeout(150);
		expect(await top(page)).not.toBe(before);
		// The page's Like button has been slid to somewhere new. A press there does nothing yet.
		const like = page.getByRole('button', { name: /^Like/ });
		const box = (await like.boundingBox())!;
		expect(box.y).toBeGreaterThan(0);
		expect(box.y).toBeLessThan(680);
		await page.mouse.click(box.x + 5, box.y + 5);
		await expect(like).toHaveText('Like (0)');
		// Later it does.
		await page.waitForTimeout(2800);
		await page.mouse.click(box.x + 5, box.y + 5);
		await expect(like).toHaveText('Like (1)');
	});
});

test.describe('a tile over the page, with the keyboard inside it', () => {
	async function inside(page: Page) {
		await open(page, '?presentation=fullscreen');
		await play(page);
		const field = page
			.frameLocator('[data-tile] iframe')
			.frameLocator('iframe')
			.frameLocator('iframe');
		await field.getByLabel('Tile field').click();
		await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('IFRAME');
	}

	test('Escape there is the tile’s; Tab comes out onto the bar, where Escape closes', async ({
		page
	}) => {
		await inside(page);
		await page.keyboard.press('Escape');
		await expect(page.locator('dialog:modal')).toBeVisible();
		await page.keyboard.press('Tab');
		await expect(stopButton(page)).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(page.locator('[data-tile] iframe')).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Play / })).toBeFocused();
	});

	test('Back closes it at the first press, whatever the tile added to the history', async ({
		page
	}) => {
		await inside(page);
		await page.evaluate(() => window.tileFixture.push(3));
		await page.waitForTimeout(600);
		await page.goBack();
		await expect(page.locator('[data-tile] iframe')).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Play / })).toBeFocused();
		await settled(page);
		await page.waitForTimeout(300);
		expect(onFixture(page)).toBe(true);
		expect(await backsToLeave(page)).toBe(1);
	});
});

test.describe('whose words are whose', () => {
	test('the card shows the post’s title; the running tile goes by its own name', async ({
		page
	}) => {
		await open(page);
		// Before it runs: the poster's title, and a credit that is about what Play runs.
		await expect(
			page.getByText('A post’s own title').or(page.getByText("A post's own title"))
		).toBeVisible();
		await expect(page.locator('[data-tile]')).toContainText(
			'Runs a mini-app by @robin.example.com'
		);
		await expect(
			page.getByRole('button', { name: 'Play mini-app by @robin.example.com' })
		).toBeVisible();
		await play(page);
		// Running: the manifest's name, not the post's title, in the bar and the labels.
		const bar = page.locator('[data-tile] dialog > header');
		await expect(bar.locator('[data-tile-name]')).toHaveText('Fixture tile');
		await expect(bar).toContainText('Mini-app by @robin.example.com');
		await expect(page.locator('[data-tile] dialog')).toHaveAttribute(
			'aria-label',
			'Fixture tile, a mini-app by @robin.example.com'
		);
		await expect(page.locator('[data-tile] iframe')).toHaveAttribute('title', 'Fixture tile');
		await expect(page.locator('[data-tile] dialog')).not.toContainText('own title');
	});
});

test.describe('a tile whose record is not the one that was posted', () => {
	test('runs, and its bar says it was republished, which is all that is known', async ({
		page
	}) => {
		await open(page, '?record=republished');
		await play(page);
		await expect(page.locator('[data-tile] dialog > header')).toContainText(
			'republished since posted'
		);
	});

	test('the posted record gets no such note', async ({ page }) => {
		await open(page);
		await play(page);
		await expect(page.locator('[data-tile] dialog > header')).not.toContainText('since posted');
	});
});

test.describe('a tile in a tab that is not shown', () => {
	const hide = (page: Page) =>
		page.evaluate(() => {
			Object.defineProperty(document, 'visibilityState', {
				get: () => 'hidden',
				configurable: true
			});
			document.dispatchEvent(new Event('visibilitychange'));
		});

	test('is stopped at once where the browser does not pause its sound', async ({ page }) => {
		// Firefox and Safari: as soon as a tile scrolled out of view is.
		await open(page, '?contained=0&closeAfter=400');
		await play(page);
		await hide(page);
		await expect(page.locator('[data-tile] iframe')).toHaveCount(0, { timeout: 3000 });
	});

	test('is kept for a while where the browser pauses its media', async ({ page }) => {
		await open(page, '?closeAfter=400');
		await play(page);
		await hide(page);
		await page.waitForTimeout(1500);
		await expect(page.locator('[data-tile] iframe')).toHaveCount(1);
	});
});

test('a tile starts at once where the browser does not contain it', async ({ page }) => {
	// Firefox and Safari: no note before the first run.
	await open(page, '?contained=0');
	await play(page);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test.describe('the keyboard, with the focus guard on', () => {
	const tileField = (page: Page) =>
		page.frameLocator('[data-tile] iframe').frameLocator('iframe').frameLocator('iframe');
	const layer = (page: Page) => page.locator('[data-tile] .tile-engage');

	test('one press on a tile that was let go of gives it the keyboard', async ({ page }) => {
		await open(page, '?focus=guard');
		await play(page);
		// A press elsewhere lets go of the tile: the page's layer is back over it.
		await page.getByRole('heading', { name: 'Tile player fixture' }).click();
		await expect(layer(page)).toBeVisible();
		const box = (await page.locator('[data-tile] iframe').boundingBox())!;
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await expect(layer(page)).toBeHidden();
		// The keyboard went in with the press, and stays.
		await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('IFRAME');
		await page.waitForTimeout(600);
		expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('IFRAME');
		// Typed keys reach the tile from there.
		await page.keyboard.press('Tab');
		await page.keyboard.type('hi');
		await expect(tileField(page).getByLabel('Tile field')).toHaveValue('hi');
	});

	test('a tile that takes the keyboard by itself gets it given back, and is stopped', async ({
		page
	}) => {
		await open(page, '?focus=guard');
		await play(page);
		// The mouse off the tile: the fixture has no dock to ask whether it was pressed.
		await page.getByRole('button', { name: 'Like (0)' }).hover();
		await page.getByRole('button', { name: 'Like (0)' }).focus();
		await page.evaluate(() => window.tileFixture.grab());
		await expect
			.poll(() => page.evaluate(() => document.activeElement?.textContent))
			.toBe('Like (0)');
		await page.evaluate(() => window.tileFixture.grab());
		await page.waitForTimeout(200);
		await page.evaluate(() => window.tileFixture.grab());
		await expect(page.getByText('Stopped: it kept taking the keyboard.')).toBeVisible();
	});
});

test.describe('the theme', () => {
	const received = (page: Page) =>
		page.evaluate(() => window.tileFixture.received() as { theme: Record<string, string> }[]);
	const last = async (page: Page) => (await received(page)).at(-1)?.theme;

	test('a tile that listens is told the page’s theme, and again when it changes', async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await open(page);
		await page.evaluate(() => document.documentElement.classList.add('light'));
		await play(page);
		expect(await received(page)).toEqual([]);
		await page.evaluate(() => window.tileFixture.listen());
		// A light page in a dark browser: light.
		await expect.poll(() => last(page)).toMatchObject({ scheme: 'light' });
		const first = (await last(page))!;
		for (const key of ['accent', 'base', 'background', 'foreground'])
			expect(first[key]).toMatch(/^#[0-9a-f]{6}$/);
		await page.evaluate(() => {
			document.documentElement.classList.replace('light', 'dark');
		});
		await expect.poll(() => last(page)).toMatchObject({ scheme: 'dark' });
		expect((await last(page))!.background).not.toBe(first.background);
		// Nothing changed: nothing more is sent.
		const count = (await received(page)).length;
		await page.evaluate(() => document.documentElement.setAttribute('data-unrelated', '1'));
		await page.waitForTimeout(300);
		expect((await received(page)).length).toBe(count);
	});

	test('what the app gives wins over what the page shows', async ({ page }) => {
		await open(page, '?accent=%23ff0000');
		await play(page);
		await page.evaluate(() => window.tileFixture.listen());
		await expect.poll(() => last(page)).toMatchObject({ accent: '#ff0000' });
	});

	test('a tile that never listens is told nothing', async ({ page }) => {
		await open(page);
		await play(page);
		await page.evaluate(() => document.documentElement.classList.toggle('dark'));
		await page.waitForTimeout(300);
		expect(await received(page)).toEqual([]);
	});
});
