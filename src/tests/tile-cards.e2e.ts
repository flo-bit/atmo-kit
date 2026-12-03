import { expect, test, type Page } from '@playwright/test';
import { openPage } from './e2e-helpers.js';

// Compact tile cards on a stream page (src/routes/components/fixtures/tile-chat): a stream that
// plays, its chat with a mini-app link and a description with one. The tile is a local stand-in.
const FIXTURE = '/components/fixtures/tile-chat';

declare global {
	interface Window {
		tileChat: { say(text: string): void };
	}
}

/** Opens the fixture from another page, so that one press of Back leaves it. */
async function open(page: Page) {
	await openPage(page, '/components/Badge');
	await page.goto(FIXTURE);
	await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true');
}
const chat = (page: Page) => page.getByRole('log', { name: 'Chat messages' });
const chatCard = (page: Page) => chat(page).getByRole('button', { name: /^Play mini-app by/ });
const frame = (page: Page) => page.locator('dialog:modal iframe');
const video = (page: Page) => page.locator('video');
const playedTo = (page: Page) =>
	video(page).evaluate((element) => (element as HTMLVideoElement).currentTime);
const chatAtBottom = (page: Page) =>
	chat(page).evaluate((list) => list.scrollHeight - list.scrollTop - list.clientHeight < 2);

for (const [name, viewport] of [
	['a phone', { width: 390, height: 844 }],
	['a desktop', { width: 1280, height: 900 }]
] as const) {
	test(`a card in the chat opens the tile over the stream, which goes on, on ${name}`, async ({
		page
	}) => {
		await page.setViewportSize(viewport);
		await open(page);
		await video(page).evaluate((element) => ((element as HTMLVideoElement).loop = true));
		await expect.poll(() => playedTo(page)).toBeGreaterThan(0.2);
		// The card has its room and the link is not repeated in the message.
		await expect(chatCard(page)).toBeVisible();
		const row = chat(page).locator('[data-uri]', { hasText: 'Try this one' });
		await expect(row).not.toContainText('at://');
		expect(Math.round((await chatCard(page).boundingBox())!.height)).toBe(54);
		await expect.poll(() => chatAtBottom(page)).toBe(true);
		const draft = page.getByRole('textbox', { name: 'Chat message' });
		await draft.fill('half a thought');
		const pageScroll = await page.evaluate(() => scrollY);

		await chatCard(page).click();
		await expect(frame(page)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Stop mini-app' })).toBeFocused();
		await expect(page.locator('dialog:modal')).toContainText('Mini-app by');
		// The stream plays on underneath, and the chat goes on taking messages.
		const before = await playedTo(page);
		await expect.poll(() => playedTo(page)).not.toBe(before);
		expect(await video(page).evaluate((element) => (element as HTMLVideoElement).paused)).toBe(
			false
		);
		await page.evaluate(() => window.tileChat.say('Still here'));
		await expect(chat(page).getByText('Still here')).toBeAttached();

		await page.keyboard.press('Escape');
		await expect(frame(page)).toHaveCount(0);
		await expect(chatCard(page)).toBeFocused();
		// Everything as it was: the draft, the chat following its newest message, the page.
		await expect(draft).toHaveValue('half a thought');
		await expect(chat(page).getByText('Still here')).toBeVisible();
		await expect.poll(() => chatAtBottom(page)).toBe(true);
		expect(await page.evaluate(() => scrollY)).toBe(pageScroll);
		expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('');
		expect(await video(page).evaluate((element) => (element as HTMLVideoElement).paused)).toBe(
			false
		);
		// Nothing was left in the history: one Back leaves the page.
		await page.waitForTimeout(300);
		await page.goBack();
		await expect(page).toHaveURL(/\/components\/Badge$/);
	});
}

test('reopened while the history is put back, the tile is never laid out in the chat', async ({
	page
}) => {
	await open(page);
	await chatCard(page).click();
	await expect(frame(page)).toBeVisible();
	await expect(page.locator('dialog:modal [role=status]')).toHaveCount(0);
	// As a tile can: entries of its own, from inside its frames. Stepping back over them takes
	// a while, and a tile started meanwhile waits for it.
	await page.evaluate(
		() =>
			new Promise<void>((resolve) => {
				addEventListener('message', (event) => event.data === 'pushed' && resolve());
				setTimeout(resolve, 1000);
				document
					.querySelector<HTMLIFrameElement>('dialog iframe')!
					.contentWindow!.postMessage({ push: 3 }, '*');
			})
	);
	const row = chat(page).locator('[data-uri]', { hasText: 'Try this one' });
	const height = Math.round((await row.boundingBox())!.height);
	await page.evaluate(() => {
		const row = [...document.querySelectorAll('[role=log] [data-uri]')].find((node) =>
			node.textContent?.includes('Try this one')
		)!;
		const heights: number[] = ((window as unknown as { heights: number[] }).heights = []);
		const sample = () => {
			heights.push(Math.round(row.getBoundingClientRect().height));
			if (heights.length < 120) requestAnimationFrame(sample);
		};
		sample();
	});
	await page.getByRole('button', { name: 'Stop mini-app' }).click();
	await chatCard(page).click();
	await expect(frame(page)).toBeVisible();
	await page.waitForTimeout(500);
	const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights);
	expect(Math.max(...heights)).toBe(height);
});

test('Back closes a tile opened from the chat, and keeps the page', async ({ page }) => {
	await open(page);
	await chatCard(page).click();
	await expect(frame(page)).toBeVisible();
	await page.goBack();
	await expect(frame(page)).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`${FIXTURE}$`));
	await expect(chatCard(page)).toBeFocused();
});

test('a card in a description opens the tile over the page as well', async ({ page }) => {
	await open(page);
	const card = page
		.locator('main [data-link-embed]')
		.getByRole('button', { name: /^Play mini-app by/ });
	await expect(card).toHaveAccessibleDescription(/Fixture tile/);
	await card.click();
	await expect(frame(page)).toBeVisible();
	await page.getByRole('button', { name: 'Stop mini-app' }).click();
	await expect(frame(page)).toHaveCount(0);
	await expect(card).toBeFocused();
});
