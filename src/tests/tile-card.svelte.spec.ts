import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../routes/layout.css';
import LinkEmbed from '../lib/components/LinkEmbed.svelte';
import RichText from '../lib/components/RichText.svelte';
import StreamChat from '../lib/streamplace/chat/StreamChat.svelte';
import { Channel } from '../lib/streamplace/channel.svelte.js';
import type { ChatMessage } from '../lib/streamplace/types.js';
import TilePlayer from '../lib/tiles/TilePlayer.svelte';
import type { TileCard } from '../lib/tiles/card.js';
import { tileLinkEmbed, type TileLinkEmbedOptions } from '../lib/tiles/link-embed.js';
import { parseTilePointer } from '../lib/tiles/pointer.js';
import { fakeHost, pendingHost } from './fake-tile-host.js';
import { moderationState } from './tile-moderation.svelte.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
const uri = `at://${did}/ing.dasl.masl/demo`;
const pointer = parseTilePointer(uri)!;
const author = { did, handle: 'robin.example.com', href: '/profile/robin.example.com' };
const contained = { supported: true, contained: true };
const picture = 'https://cdn.example.com/protist.jpg';
const card: TileCard = { title: 'Protist', image: picture, author: { did, handle: author.handle } };
const play = () => page.getByRole('button', { name: 'Play mini-app by @robin.example.com' });
const modal = () => document.querySelector('dialog:modal');

describe('TilePlayer compact', () => {
	it('is one row with the picture, the title and the author, and loads nothing', async () => {
		const { host, calls } = fakeHost();
		const { container } = await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Protist',
			description: 'Not shown in a compact card',
			image: picture,
			compact: true
		});
		await expect.element(play()).toBeEnabled();
		await expect.element(play()).toHaveAccessibleDescription(/Protist/);
		await expect.element(page.getByText('Mini-app by @robin.example.com')).toBeVisible();
		const img = container.querySelector('img')!;
		expect(img.getAttribute('src')).toBe(picture);
		// Many in a long chat: loaded as they come near, and telling no one where they are shown.
		expect(img.getAttribute('loading')).toBe('lazy');
		expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
		// A row that does not stretch across a wide page.
		expect(getComputedStyle(container.querySelector('[data-tile]')!).maxWidth).toBe('448px');
		expect(document.body.textContent).not.toContain('Not shown in a compact card');
		expect(
			Math.round(container.querySelector('[data-tile] > div')!.getBoundingClientRect().height)
		).toBe(56);
		expect(container.querySelector('iframe')).toBeNull();
		expect(modal()).toBeNull();
		expect(calls.load).toBe(0);
		expect(calls.begin).toBe(0);
	});

	it('opens the tile over the page and stays in place; closing returns to it', async () => {
		const { host, calls } = pendingHost();
		const { container } = await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Protist',
			compact: true
		});
		const height = container.getBoundingClientRect().height;
		await play().click();
		await expect.poll(() => modal()).not.toBeNull();
		expect(calls.load).toBe(1);
		await expect.element(page.getByRole('button', { name: 'Stop mini-app' })).toHaveFocus();
		// The card is still where it was, at its size: nothing around it moves.
		expect(container.getBoundingClientRect().height).toBe(height);
		expect(page.getByRole('button', { name: 'Full screen' }).elements()).toHaveLength(0);
		expect(page.getByRole('button', { name: 'Show in post' }).elements()).toHaveLength(0);
		await page.getByRole('button', { name: 'Stop mini-app' }).click();
		await expect.poll(() => modal()).toBeNull();
		await expect.element(play()).toHaveFocus();
		expect(calls.end).toBeGreaterThanOrEqual(1);

		// Escape closes it too.
		await play().click();
		await expect.element(page.getByRole('button', { name: 'Stop mini-app' })).toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => modal()).toBeNull();
		await expect.element(play()).toHaveFocus();
		expect(container.querySelector('dialog')).toBeNull();
	});

	it('covers the card under a warning, with the reason and Show', async () => {
		const { host, calls } = fakeHost();
		const { container } = await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Protist',
			image: picture,
			warning: 'Adult content',
			compact: true
		});
		await expect.element(page.getByText('Adult content')).toBeVisible();
		expect(container.querySelector('img')).toBeNull();
		expect(document.body.textContent).not.toContain('Protist');
		expect(container.querySelector('button[aria-label^="Play"]')).toBeNull();
		await page.getByRole('button', { name: 'Show' }).click();
		await expect.element(play()).toHaveFocus();
		expect(container.querySelector('img')).not.toBeNull();
		expect(calls.load).toBe(0);
	});

	it('says why, under a warning, when it cannot be played either', async () => {
		const { host } = fakeHost();
		await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Protist',
			warning: 'Adult content',
			playable: false,
			reason: 'Blocked account',
			compact: true
		});
		await expect.element(page.getByText('Adult content · Blocked account')).toBeVisible();
		expect(page.getByRole('button', { name: 'Show' }).elements()).toHaveLength(0);
	});

	it('cannot be started when not playable, and says why', async () => {
		const { host, calls } = fakeHost();
		await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Protist',
			playable: false,
			reason: 'Blocked account',
			compact: true
		});
		await expect.element(play()).toBeDisabled();
		await expect.element(page.getByText('Blocked account')).toBeVisible();
		expect(calls.load).toBe(0);
	});

	it('says what went wrong on the card when the tile does not start', async () => {
		const { host } = fakeHost('integrity');
		await render(TilePlayer, {
			pointer,
			author,
			host,
			support: contained,
			title: 'Protist',
			compact: true
		});
		await play().click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('This mini-app is broken and cannot run.');
		expect(modal()).toBeNull();
		await expect.element(play()).toHaveFocus();
	});

	it('asks first, over the page, in a browser that does not contain tiles', async () => {
		const { host, calls } = fakeHost();
		await render(TilePlayer, {
			pointer,
			author,
			host,
			title: 'Protist',
			support: { supported: true, contained: false },
			compact: true
		});
		await play().click();
		const note = page.getByRole('alertdialog', { name: 'Before you run this mini-app' });
		await expect.element(note).toHaveFocus();
		expect(modal()).not.toBeNull();
		// The modal is the note: no dialog inside a dialog.
		expect(modal()!.getAttribute('role')).toBe('alertdialog');
		expect(modal()!.querySelector('[role]')).toBeNull();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => modal()).toBeNull();
		await expect.element(play()).toHaveFocus();
		await play().click();
		await page.getByRole('button', { name: 'Run anyway' }).click();
		await expect.poll(() => calls.load).toBe(1);
		expect(calls.notice).toBe(1);
	});
});

describe('tileLinkEmbed, compact', () => {
	const options = (extra: TileLinkEmbedOptions = {}) => ({
		host: fakeHost().host,
		loadCard: async () => card,
		...extra
	});

	it('is the small card where the app asks for it, and where the place does', async () => {
		render(LinkEmbed, { url: uri, embeds: [tileLinkEmbed(options({ compact: true }))] });
		await expect.element(play()).toBeVisible();
		await expect.element(page.getByText('Mini-app by @robin.example.com')).toBeVisible();
		document.body.innerHTML = '';
		// The place's own hint (a chat) without the option.
		render(LinkEmbed, { url: uri, embeds: [tileLinkEmbed(options())], compact: true });
		await expect.element(page.getByText('Mini-app by @robin.example.com')).toBeVisible();
	});

	it('shows nothing of the tile before both accounts are known, and keeps its room', async () => {
		const moderation = moderationState();
		const asked: (string | undefined)[] = [];
		const embed = tileLinkEmbed(
			options({
				compact: true,
				// Both the writer's and the tile author's verdicts must be known.
				verdict: (pointer, _card, { by }) => {
					asked.push(by);
					const writer = moderation[by ?? ''];
					const owner = moderation[pointer.did];
					if (!writer || !owner) return { pending: true };
					return { ...owner, warning: writer.warning ?? owner.warning };
				}
			})
		);
		const { container } = render(LinkEmbed, { url: uri, embeds: [embed], by: 'did:plc:sender' });
		await expect.poll(() => container.querySelector('[data-embed-pending]')).not.toBeNull();
		expect(
			Math.round(container.querySelector('[data-embed-pending]')!.getBoundingClientRect().height)
		).toBe(56);
		expect(container.textContent).not.toContain('Protist');
		expect(container.querySelector('img')).toBeNull();
		expect(asked).toContain('did:plc:sender');

		moderation[did] = {};
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(container.querySelector('[data-embed-pending]')).not.toBeNull();
		moderation['did:plc:sender'] = { warning: 'Rude' };
		// A warned sender: covered, with the reason and Show.
		await expect.element(page.getByText('Rude')).toBeVisible();
		expect(container.textContent).not.toContain('Protist');
		await page.getByRole('button', { name: 'Show' }).click();
		await expect.element(play()).toBeVisible();
		expect(container.querySelector('img')).not.toBeNull();
	});

	it('does not ask for the card before the moderation is known, nor for a hidden one', async () => {
		const moderation = moderationState();
		let loads = 0;
		const embed = (verdict: TileLinkEmbedOptions['verdict']) =>
			tileLinkEmbed(options({ compact: true, loadCard: async () => (loads++, card), verdict }));
		render(LinkEmbed, {
			url: uri,
			embeds: [embed((pointer) => moderation[pointer.did] ?? { pending: true })]
		});
		await expect.poll(() => document.querySelector('[data-embed-pending]')).not.toBeNull();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(loads).toBe(0);
		moderation[did] = {};
		await expect.element(play()).toBeVisible();
		expect(loads).toBe(1);
		document.body.innerHTML = '';
		render(LinkEmbed, { url: uri, embeds: [embed(() => ({ hidden: true }))] });
		await expect.element(page.getByText(uri)).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(loads).toBe(1);
	});

	it('is the plain link when the verdict throws: moderation fails closed', async () => {
		let loads = 0;
		const { container } = render(LinkEmbed, {
			url: uri,
			embeds: [
				tileLinkEmbed(
					options({
						compact: true,
						loadCard: async () => (loads++, card),
						verdict: () => {
							throw new Error('moderation broke');
						}
					})
				)
			]
		});
		await expect.element(page.getByText(uri)).toBeVisible();
		expect(container.querySelector('button, img')).toBeNull();
		expect(loads).toBe(0);
	});

	it('is the plain link when moderation hides it', async () => {
		const { container } = render(LinkEmbed, {
			url: uri,
			embeds: [tileLinkEmbed(options({ compact: true, verdict: () => ({ hidden: true }) }))]
		});
		await expect.element(page.getByText(uri)).toBeVisible();
		expect(container.querySelector('button, img, [data-embed-pending]')).toBeNull();
		expect(container.textContent).not.toContain('Protist');
	});

	it('is the plain link when the card cannot be loaded, never the card', async () => {
		const { container } = render(LinkEmbed, {
			url: uri,
			embeds: [
				tileLinkEmbed(
					options({
						compact: true,
						loadCard: async () => {
							throw new Error('offline');
						}
					})
				)
			]
		});
		await expect.element(page.getByText(uri)).toBeVisible();
		expect(container.querySelector('button, [data-embed-pending]')).toBeNull();
	});

	it('is the plain link for a tile that is gone', async () => {
		const { container } = render(LinkEmbed, {
			url: uri,
			embeds: [tileLinkEmbed(options({ compact: true, loadCard: async () => null }))]
		});
		await expect.element(page.getByText(uri)).toBeVisible();
		expect(container.querySelector('button, [data-embed-pending]')).toBeNull();
	});

	describe('in a browser that cannot run tiles', () => {
		afterEach(() => {
			delete (navigator as unknown as Record<string, unknown>).serviceWorker;
		});

		it('is the plain link', async () => {
			Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });
			const { container } = render(LinkEmbed, {
				url: uri,
				embeds: [tileLinkEmbed(options({ compact: true }))]
			});
			await expect.element(page.getByText(uri)).toBeVisible();
			expect(container.querySelector('button')).toBeNull();
		});
	});

	it('passes the writer of a text to the verdict, in a description', async () => {
		const seen: (string | undefined)[] = [];
		render(RichText, {
			text: `Today's mini-app:\n${uri}`,
			detectLinks: true,
			by: 'did:plc:streamer',
			embeds: [
				tileLinkEmbed(options({ compact: true, verdict: (_p, _c, { by }) => (seen.push(by), {}) }))
			]
		});
		await expect.element(play()).toBeVisible();
		expect(seen).toContain('did:plc:streamer');
	});
});

describe('StreamChat with tile links', () => {
	const streamer = 'did:plc:streamerstreamerstreamer';
	let count = 0;
	function message(handle: string, text: string): ChatMessage {
		const at = new Date(Date.now() - 60_000 + ++count * 1000).toISOString();
		const author = `did:plc:${handle.split('.')[0]}`;
		return {
			$type: 'place.stream.chat.defs#messageView',
			uri: `at://${author}/place.stream.chat.message/t${count}`,
			cid: `c${count}`,
			author: { did: author, handle },
			indexedAt: at,
			record: { $type: 'place.stream.chat.message', text, createdAt: at, streamer }
		} as ChatMessage;
	}
	function chat(...messages: ChatMessage[]) {
		const channel = new Channel(streamer, { live: true });
		channel.receive(messages);
		channel.connected = true;
		return channel;
	}
	const rows = () => [...document.querySelectorAll<HTMLElement>('[role=log] [data-uri]')];
	const other = (key: string) => `at://${did}/ing.dasl.masl/${key}`;

	it('shows a tile at-URI as the small card, without repeating it in the text', async () => {
		const seen: (string | undefined)[] = [];
		const embed = tileLinkEmbed({
			host: fakeHost().host,
			loadCard: async () => card,
			verdict: (_p, _c, { by }) => (seen.push(by), {})
		});
		await render(StreamChat, {
			channel: chat(message('alice.example', `Try this ${uri}`)),
			embeds: [embed]
		});
		await expect.element(play()).toBeVisible();
		expect(rows()[0].textContent).toContain('Try this');
		expect(rows()[0].textContent).not.toContain('at://');
		// The card is the small one, whatever the app chose: a chat asks for it.
		expect(document.body.textContent).toContain('Mini-app by @robin.example.com');
		expect(seen).toContain('did:plc:alice');
	});

	it('gives each tile link its own card, at most three, besides the first link', async () => {
		await render(StreamChat, {
			channel: chat(
				message('alice.example', `Two: ${other('a')} ${other('b')}`),
				message(
					'bob.example',
					`https://example.com/a ${other('a')} ${other('b')} ${other('c')} ${other('d')}`
				)
			),
			embeds: [tileLinkEmbed({ host: fakeHost().host, loadCard: async () => card })]
		});
		const cards = (row: number) =>
			rows()[row]?.querySelectorAll('button[aria-label^="Play mini-app"]').length;
		await expect.poll(() => cards(0)).toBe(2);
		await expect.poll(() => cards(1)).toBe(3);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(cards(1)).toBe(3);
		// At-URIs shown as cards are left out of the text where they end it.
		expect(rows()[0].textContent).toContain('Two:');
		expect(rows()[0].textContent).not.toContain('at://');
		// The fourth has no card and stays, and with it the ones before it.
		expect(rows()[1].textContent).toContain('https://example.com/a');
		expect(rows()[1].textContent).toContain(other('d'));
	});

	it('keeps the room of a card while it loads, so the chat does not jump', async () => {
		let resolve: (value: TileCard) => void = () => {};
		const embed = tileLinkEmbed({
			host: fakeHost().host,
			loadCard: () => new Promise((done) => (resolve = done))
		});
		await render(StreamChat, { channel: chat(message('alice.example', uri)), embeds: [embed] });
		await expect.poll(() => document.querySelector('[data-embed-pending]')).not.toBeNull();
		const before = rows()[0].getBoundingClientRect().height;
		// Nothing to hide yet.
		const hide = () => page.getByRole('button', { name: 'Hide preview' }).elements().length;
		expect(hide()).toBe(0);
		resolve(card);
		await expect.element(play()).toBeVisible();
		expect(rows()[0].getBoundingClientRect().height).toBe(before);
		expect(hide()).toBe(1);
	});

	it('leaves the link in the text when the card cannot be shown', async () => {
		const embed = tileLinkEmbed({
			host: fakeHost().host,
			loadCard: async () => {
				throw new Error('offline');
			}
		});
		await render(StreamChat, {
			channel: chat(message('alice.example', `Try this ${uri}`)),
			embeds: [embed]
		});
		await expect.poll(() => rows()[0]?.textContent).toContain(uri);
		expect(rows()[0].querySelector('button[aria-label^="Play"], [data-embed-pending]')).toBeNull();
	});

	it('leaves at-URIs to embeds with a compact form: others are for articles', async () => {
		const post = `at://alice.example/app.bsky.feed.post/3abc`;
		let mounted = 0;
		const component = async () => {
			mounted++;
			return { default: (await import('./LinkEmbedFixture.svelte')).default };
		};
		// As an app's post card and its own full-size tile line: both take at-URIs, in articles.
		const embeds = [
			{
				id: 'post',
				label: 'post',
				match: () => null,
				matchAtUri: ({ collection }: { collection: string }) =>
					collection === 'app.bsky.feed.post' ? {} : null,
				load: component
			},
			{
				id: 'tile-line',
				label: 'mini-app',
				match: () => null,
				matchAtUri: ({ collection }: { collection: string }) =>
					collection === 'ing.dasl.masl' ? {} : null,
				load: component
			}
		];
		await render(StreamChat, {
			channel: chat(message('alice.example', post), message('bob.example', `Try ${uri}`)),
			embeds
		});
		await expect.poll(() => rows().length).toBe(2);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(rows()[0].textContent).toContain(post);
		expect(rows()[1].textContent).toContain(uri);
		expect(mounted).toBe(0);
	});

	it('keeps the link in the text when the app’s verdict throws', async () => {
		const embed = tileLinkEmbed({
			host: fakeHost().host,
			loadCard: async () => card,
			verdict: () => {
				throw new Error('moderation broke');
			}
		});
		await render(StreamChat, {
			channel: chat(message('alice.example', `Try this ${uri}`)),
			embeds: [embed]
		});
		await expect.poll(() => rows()[0]?.textContent).toContain(uri);
		expect(document.body.textContent).not.toContain('Protist');
		expect(rows()[0].querySelector('button[aria-label^="Play"]')).toBeNull();
	});

	it('takes the card away with a hidden message, and stops its tile', async () => {
		const { host, calls } = pendingHost();
		const first = message('alice.example', uri);
		const channel = chat(first, message('bob.example', 'Hi'));
		await render(StreamChat, {
			channel,
			embeds: [tileLinkEmbed({ host, loadCard: async () => card })]
		});
		await play().click();
		await expect.poll(() => modal()).not.toBeNull();
		channel.hideLocally(first.uri);
		await expect.poll(() => rows().length).toBe(1);
		await expect.poll(() => modal()).toBeNull();
		expect(document.querySelector('[data-tile]')).toBeNull();
		expect(calls.end).toBeGreaterThanOrEqual(1);
	});

	it('keeps the chat as it was while a tile is open and after', async () => {
		const { host } = pendingHost();
		const channel = chat(message('alice.example', uri));
		await render(StreamChat, {
			channel,
			viewer: { did: 'did:plc:viewer', handle: 'viewer.example' },
			embeds: [tileLinkEmbed({ host, loadCard: async () => card })]
		});
		const input = page.getByRole('textbox', { name: 'Chat message' });
		await input.fill('half a thought');
		await play().click();
		await expect.poll(() => modal()).not.toBeNull();
		channel.receive([message('bob.example', 'Still here')]);
		await expect.poll(() => rows().length).toBe(2);
		await page.getByRole('button', { name: 'Stop mini-app' }).click();
		await expect.poll(() => modal()).toBeNull();
		await expect.element(play()).toHaveFocus();
		await expect.element(input).toHaveValue('half a thought');
	});
});
