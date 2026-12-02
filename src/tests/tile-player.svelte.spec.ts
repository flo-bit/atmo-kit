import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../routes/layout.css';
import LinkEmbed from '../lib/components/LinkEmbed.svelte';
import RichText from '../lib/components/RichText.svelte';
import EditorEmbedContextFixture from './EditorEmbedContextFixture.svelte';
import { parseRichText } from '../lib/richtext.js';
import TilePlayer from '../lib/tiles/TilePlayer.svelte';
import { tileLinkEmbed } from '../lib/tiles/link-embed.js';
import { TileHostError, type TileHost } from '../lib/tiles/host.js';
import { parseTilePointer } from '../lib/tiles/pointer.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
const pointer = parseTilePointer(`at://${did}/ing.dasl.masl/demo`)!;
const author = { did, handle: 'robin.example.com', href: '/profile/robin.example.com' };
const contained = { supported: true, contained: true };

/** A host that loads nothing: it records what was asked of it and fails with `code`. */
function fakeHost(code = 'not-found') {
	const calls = { load: 0, begin: 0, end: 0, notice: 0 };
	let seen = false;
	const host: TileHost = {
		loadDomain: 'load.example.test',
		closeAfter: 3000,
		closeAfterHidden: 30000,
		scrollGuard: 'undo',
		async load() {
			calls.load++;
			throw new TileHostError(code);
		},
		begin: () => void calls.begin++,
		seen: () => {},
		end: () => void calls.end++,
		closing: () => {},
		settled: async () => {},
		running: 0,
		stopAll: async () => {},
		historyDirty: false,
		noticeSeen: () => seen,
		markNoticeSeen: () => {
			seen = true;
			calls.notice++;
		}
	};
	return { host, calls };
}

describe('TilePlayer', () => {
	it('shows a card that names the author and loads nothing before a click', async () => {
		const { host, calls } = fakeHost();
		const { container } = await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Pong',
			description: 'A retro game'
		});
		await expect.element(page.getByText('Pong', { exact: true })).toBeVisible();
		await expect.element(page.getByText('A retro game')).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: '@robin.example.com' }))
			.toHaveAttribute('href', '/profile/robin.example.com');
		// The button says whose code it runs; the post's title is only its description.
		const play = page.getByRole('button', { name: 'Play mini-app by @robin.example.com' });
		await expect.element(play).toBeEnabled();
		await expect.element(play).toHaveAccessibleDescription('Pong');
		// The credit is about what Play runs, set apart from the poster's words.
		await expect.element(page.getByText('Runs a mini-app by')).toBeVisible();
		expect(container.querySelector('iframe')).toBeNull();
		expect(calls.load).toBe(0);
	});

	it('names the DID when the author passed in is another account', async () => {
		const { host } = fakeHost();
		await render(TilePlayer, {
			pointer,
			host,
			support: contained,
			title: 'Pong',
			author: { did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', handle: 'someone.else', href: '/x' }
		});
		await expect.element(page.getByText(did)).toBeVisible();
		expect(document.body.textContent).not.toContain('someone.else');
		expect(document.querySelector('a[data-tile-author]')).toBeNull();
	});

	it('cannot be started when the app says it is not playable', async () => {
		const { host, calls } = fakeHost();
		await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Pong',
			playable: false,
			reason: 'Blocked account'
		});
		await expect.element(page.getByRole('button', { name: /^Play mini-app by/ })).toBeDisabled();
		await expect.element(page.getByText('Blocked account')).toBeVisible();
		expect(calls.load).toBe(0);
	});

	it('keeps a content warning in front of the play control', async () => {
		const { host, calls } = fakeHost();
		await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Pong',
			image: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
			warning: 'Adult content'
		});
		await expect.element(page.getByText('Adult content')).toBeVisible();
		expect(document.querySelector('button[aria-label^="Play"]')).toBeNull();
		expect(document.querySelector('img')).toBeNull();
		await page.getByRole('button', { name: 'Show' }).click();
		await expect.element(page.getByRole('button', { name: /^Play mini-app by/ })).toBeEnabled();
		expect(calls.load).toBe(0);
	});

	it('shows a note before the first run in a browser that does not contain tiles', async () => {
		const { host, calls } = fakeHost();
		const props = {
			pointer,
			author,
			host,
			title: 'Pong',
			support: { supported: true, contained: false }
		};
		await render(TilePlayer, props);
		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await expect.element(page.getByText(/does not fully isolate mini-apps/)).toBeVisible();
		expect(calls.load).toBe(0);
		// The note has the keyboard and is announced, with its text as its description.
		const note = page.getByRole('alertdialog', { name: 'Before you run this mini-app' });
		await expect.element(note).toHaveFocus();
		await expect
			.element(note)
			.toHaveAccessibleDescription(/does not fully isolate mini-apps.*@robin\.example\.com/);
		await page.getByRole('button', { name: 'Cancel' }).click();
		// Cancel puts the keyboard back on Play.
		await expect.element(page.getByRole('button', { name: /^Play mini-app by/ })).toHaveFocus();
		expect(calls.notice).toBe(0);
		// Escape cancels as well.
		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await expect.element(note).toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect.element(page.getByRole('button', { name: /^Play mini-app by/ })).toHaveFocus();
		expect(calls.load).toBe(0);

		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await page.getByRole('button', { name: 'Run anyway' }).click();
		await expect.poll(() => calls.load).toBe(1);
		expect(calls.notice).toBe(1);
		// The second time there is no note.
		await expect.element(page.getByText('This mini-app no longer exists.')).toBeVisible();
		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await expect.poll(() => calls.load).toBe(2);
	});

	it('says so plainly when the browser cannot run tiles, and asks for nothing', async () => {
		const { host, calls } = fakeHost();
		await render(TilePlayer, {
			pointer,
			author,
			host,
			title: 'Pong',
			support: { supported: false, contained: false }
		});
		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('This browser is too old to run mini-apps.');
		expect(calls.load).toBe(0);
		expect(calls.begin).toBe(0);
	});

	it('stops when the app says it may no longer play', async () => {
		const { host, calls } = fakeHost();
		// A load that never ends: the tile stays in its running state.
		host.load = () => new Promise(() => {});
		const props = { pointer, author, host, support: contained, title: 'Pong' };
		const { container, rerender } = await render(TilePlayer, props);
		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await expect.element(page.getByRole('button', { name: 'Stop mini-app' })).toBeVisible();
		await rerender({ ...props, playable: false, reason: 'Blocked account' });
		await expect.element(page.getByRole('button', { name: /^Play mini-app by/ })).toBeDisabled();
		await expect.element(page.getByText('Blocked account')).toBeVisible();
		expect(container.querySelector('dialog')).toBeNull();
		expect(calls.end).toBeGreaterThanOrEqual(1);
	});

	it('returns to the card with a plain message when the tile cannot be loaded', async () => {
		const { host, calls } = fakeHost('integrity');
		const { container } = await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Pong'
		});
		await page.getByRole('button', { name: /^Play mini-app by/ }).click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('This mini-app is broken and cannot run.');
		expect(container.querySelector('iframe')).toBeNull();
		expect(container.querySelector('dialog')).toBeNull();
		expect(calls.begin).toBe(1);
		expect(calls.end).toBeGreaterThanOrEqual(1);
		await expect.element(page.getByRole('button', { name: /^Play mini-app by/ })).toHaveFocus();
	});
});

describe('tileLinkEmbed', () => {
	const uri = `at://${did}/ing.dasl.masl/demo`;

	it('shows an at-URI line as a card that loads nothing of the tile before Play', async () => {
		const { host, calls } = fakeHost();
		let cards = 0;
		const embed = tileLinkEmbed({
			host,
			loadCard: async () => (
				cards++,
				{ title: 'Protist', author: { did, handle: 'robin.example.com' } }
			),
			authorHref: (_, handle) => `/profile/${handle}`
		});
		render(RichText, {
			content: parseRichText(`Hi\n\n${uri}`, { markdown: true }),
			embeds: [embed]
		});
		const play = page.getByRole('button', { name: 'Play mini-app by @robin.example.com' });
		await expect.element(play).toBeVisible();
		await expect.element(page.getByText('Protist')).toBeVisible();
		expect(cards).toBe(1);
		expect(calls.load).toBe(0);
		expect(
			performance.getEntriesByType('resource').some((entry) => entry.name.includes('webtil.es'))
		).toBe(false);
		await play.click();
		await expect.poll(() => calls.load).toBe(1);
	});

	it('keeps the at-URI as text when there is no such tile', async () => {
		const { container } = render(RichText, {
			content: parseRichText(uri, { markdown: true }),
			embeds: [tileLinkEmbed({ loadCard: async () => null })]
		});
		await expect.element(page.getByText(uri)).toBeVisible();
		expect(container.querySelector('a')).toBeNull();
		expect(container.querySelector('button')).toBeNull();
	});

	describe('with clickToLoad', () => {
		// Never loads, which does not matter: insertions are counted.
		const picture = 'https://cdn.example.com/protist.jpg';
		const card = async () => ({
			title: 'Protist',
			image: picture,
			author: { did, handle: 'robin.example.com' }
		});
		const play = () => page.getByRole('button', { name: 'Play mini-app by @robin.example.com' });
		// Every picture ever put in the page, also one removed again when it failed to load.
		let inserted = 0;
		const watcher = new MutationObserver((records) => {
			for (const record of records)
				for (const node of record.addedNodes)
					if (
						node instanceof Element &&
						(node.matches(`img[src="${picture}"]`) || node.querySelector(`img[src="${picture}"]`))
					)
						inserted++;
		});
		const pictures = () => inserted;
		beforeEach(() => {
			inserted = 0;
			watcher.observe(document.body, { childList: true, subtree: true });
		});
		afterEach(() => watcher.disconnect());

		it('notices the picture without it, as a control', async () => {
			render(LinkEmbed, { url: uri, embeds: [tileLinkEmbed({ loadCard: card })] });
			await expect.element(play()).toBeVisible();
			await expect.poll(pictures).toBeGreaterThan(0);
		});

		it('leaves the picture out, with no load button, through the LinkEmbed prop', async () => {
			render(LinkEmbed, {
				url: uri,
				embeds: [tileLinkEmbed({ loadCard: card })],
				clickToLoad: true
			});
			await expect.element(play()).toBeVisible();
			expect(pictures()).toBe(0);
			expect(page.getByRole('button', { name: 'Load mini-app' }).elements()).toHaveLength(0);
		});

		it('leaves the picture out in the editor, which mounts embeds without context', async () => {
			render(EditorEmbedContextFixture, {
				options: { embeds: [tileLinkEmbed({ loadCard: card })], clickToLoad: true },
				value: uri
			});
			await expect.element(play()).toBeVisible();
			expect(pictures()).toBe(0);
		});
	});
});
