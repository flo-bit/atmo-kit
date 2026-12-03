import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import LinkEmbed from '../lib/components/LinkEmbed.svelte';
import RichText from '../lib/components/RichText.svelte';
import { defaultLinkEmbeds } from '../lib/embeds/defaults.js';
import { linkEmbedUrls, loadLinkEmbedData, loadLinkEmbed } from '../lib/embeds/load.js';
import { isClickToLoad, resolveLinkEmbed } from '../lib/embeds/resolve.js';
import type { LinkEmbed as Definition } from '../lib/embeds/types.js';
import { documentToEditor, editorToDocument } from '../lib/editor/document.js';
import { isBareAtUri, paragraphParts, parseRichText, richTextToMarkdown } from '../lib/richtext.js';
import { loadTileCard, tileCardFrom } from '../lib/tiles/card.js';
import { tileLinkEmbed } from '../lib/tiles/link-embed.js';
import { parseTilePointer } from '../lib/tiles/pointer.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
const tile = `at://${did}/ing.dasl.masl/3n3p2o7y7g22o`;
const post = 'https://bsky.app/profile/alice.example/post/3n27yw4tk7k2s';

/** Takes at-URIs of one collection, and no links. */
const recordEmbed: Definition<{ id: string }> = {
	id: 'record',
	label: 'record',
	match: () => null,
	matchAtUri: ({ collection, rkey }) => (collection === 'ing.dasl.masl' ? { id: rkey } : null),
	load: () => import('./LinkEmbedFixture.svelte')
};
const embeds = [recordEmbed, ...defaultLinkEmbeds];
const isEmbed = (list: readonly Definition[]) => (url: string) => !!resolveLinkEmbed(url, list);

function parts(text: string, list: readonly Definition[] = embeds) {
	const doc = parseRichText(text, { markdown: true, detectLinks: true });
	return doc.children.flatMap((block) =>
		block.type === 'paragraph'
			? paragraphParts(block.children, isEmbed(list), { atUri: true }).map(
					(part) =>
						part.embed ??
						part.children.map((n) =>
							n.type === 'break' ? '\n' : n.type === 'link' ? '<a>' : (n.value ?? `<${n.type}>`)
						)
				)
			: []
	);
}

describe('isBareAtUri', () => {
	it.each([
		[tile, tile],
		[`  ${tile}\n`, tile],
		['at://did:web:example.com/ing.dasl.masl/x', 'at://did:web:example.com/ing.dasl.masl/x'],
		[
			'at://alice.bsky.social/app.bsky.feed.post/3k',
			'at://alice.bsky.social/app.bsky.feed.post/3k'
		],
		// Allowed by the record key syntax, though a tile at either is not found (see the guide).
		[`at://${did}/ing.dasl.masl/a_b~c:d`, `at://${did}/ing.dasl.masl/a_b~c:d`],
		[`${tile}.`, `${tile}.`]
	])('accepts %s', (text, uri) => {
		expect(isBareAtUri(text)).toBe(uri);
	});

	it.each([
		`${tile}?x=1`,
		`${tile}#frag`,
		`at://${did}/ing.dasl.masl`,
		`at://${did}/ing.dasl.masl/a/b`,
		`at://${did}`,
		'at://',
		`at://${did}/ing.dasl.masl/a b`,
		`see ${tile}`,
		`AT://${did}/ing.dasl.masl/x`,
		`at://${did}/notansid/x`,
		`at://${did}/1ing.dasl/x`,
		`at://${did}/ing.dasl.masl/..`,
		`at://${did}/ing.dasl.masl/${'a'.repeat(513)}`,
		`at://${'a'.repeat(2050)}/ing.dasl.masl/x`,
		'https://example.com/a/b',
		'at://:::/ing.dasl.masl/x',
		'at://-/ing.dasl.masl/x',
		'at://%2e%2e/ing.dasl.masl/x',
		`at://${did}/a.b-/x`,
		`at://${did}/ing.dasl.masl/.`,
		7,
		null
	])('rejects %s', (text) => {
		expect(isBareAtUri(text)).toBeUndefined();
	});
});

describe('resolveLinkEmbed with at-URIs', () => {
	it('is asked only of embeds with matchAtUri', () => {
		expect(resolveLinkEmbed(tile, defaultLinkEmbeds)).toBeNull();
		expect(resolveLinkEmbed(tile, embeds)).toMatchObject({
			embed: recordEmbed,
			ref: { id: '3n3p2o7y7g22o' },
			url: tile
		});
		expect(resolveLinkEmbed(`at://${did}/app.bsky.feed.post/x`, embeds)).toBeNull();
	});

	it('never shows an http URL to matchAtUri, and survives one that throws', () => {
		const matchAtUri = vi.fn(() => ({}));
		expect(resolveLinkEmbed(post, [{ ...recordEmbed, matchAtUri }])).toBeNull();
		expect(matchAtUri).not.toHaveBeenCalled();
		const throwing: Definition = {
			...recordEmbed,
			id: 'throws',
			matchAtUri: () => {
				throw new Error('no');
			}
		};
		expect(resolveLinkEmbed(tile, [throwing, recordEmbed])?.embed).toBe(recordEmbed);
	});
});

describe('paragraphParts with at-URIs', () => {
	it('embeds an at-URI alone on its line, and nothing else', () => {
		expect(parts(tile)).toEqual([tile]);
		expect(parts(`Intro\n${tile}\nmore`)).toEqual([['Intro'], tile, ['more']]);
		expect(parts(`see ${tile} here`)).toEqual([[`see ${tile} here`]]);
		expect(parts(`**${tile}**`)).toEqual([['<strong>']]);
		expect(parts(`\`${tile}\``)).toEqual([[tile]]);
		expect(parts(`${tile}\n${post}`)).toEqual([tile, post]);
	});

	it('changes nothing for apps without an embed that takes at-URIs', () => {
		for (const text of [tile, `Intro\n${tile}\nmore`, `${tile}\n${post}`]) {
			const doc = parseRichText(text, { markdown: true, detectLinks: true });
			const children = (doc.children[0] as { children: unknown[] }).children;
			const before = paragraphParts(children, (url) => !!resolveLinkEmbed(url, defaultLinkEmbeds));
			expect(before.filter((part) => part.embed?.startsWith('at:'))).toEqual([]);
		}
		expect(parts(`Intro\n${tile}\nmore`, defaultLinkEmbeds)).toEqual([
			['Intro', '\n', tile, '\n', 'more']
		]);
	});

	it('offers at-URIs only to predicates that opted in', () => {
		const doc = parseRichText(`Intro\n${tile}`, { markdown: true, detectLinks: true });
		const children = (doc.children[0] as { children: unknown[] }).children;
		// An app's own predicate that parses URLs, as was safe before.
		const strict = vi.fn((url: string) => new URL(url).hostname === 'example.com');
		expect(paragraphParts(children, strict)).toHaveLength(1);
		expect(strict).not.toHaveBeenCalled();
		const all = vi.fn(() => true);
		expect(paragraphParts(children, all).some((part) => part.embed)).toBe(false);
		expect(paragraphParts(children, all, { atUri: true }).at(-1)?.embed).toBe(tile);
	});

	it('works in plain text too', () => {
		const doc = parseRichText(`Hi\n${tile}`, { detectLinks: true });
		expect(linkEmbedUrls(doc, embeds)).toEqual([tile]);
		expect(linkEmbedUrls(doc, defaultLinkEmbeds)).toEqual([]);
	});
});

describe('loading at-URI embeds ahead', () => {
	it('keys the data by the at-URI', async () => {
		const data = vi.fn(async (ref: { id: string }) => ({ name: ref.id }));
		const doc = parseRichText(`Hi\n\n${tile}`, { markdown: true });
		expect(await loadLinkEmbedData(doc, [{ ...recordEmbed, data }])).toEqual({
			[tile]: { name: '3n3p2o7y7g22o' }
		});
	});
});

describe('the LinkEmbed fallback', () => {
	it('shows an at-URI as text, never as a link', () => {
		const { body } = render(LinkEmbed, { props: { url: tile, embeds: [] } });
		expect(body).toContain(tile);
		expect(body).not.toContain('<a');
	});
});

describe('RichText with a custom embedLink', () => {
	it('never hands it an at-URI', () => {
		const embedLink = vi.fn((url: string) => new URL(url).hostname === 'example.com');
		const { body } = render(RichText, {
			props: {
				content: parseRichText(`Intro\n${tile}`, { markdown: true }),
				embedLink,
				linkEmbed: (() => {}) as never,
				embeds: embeds
			}
		});
		expect(body).toContain(tile);
		expect(embedLink).not.toHaveBeenCalled();
		const plain = vi.fn((url: string) => new URL(url).hostname === 'example.com');
		render(RichText, {
			props: { text: `Intro\n${tile}`, embedLink: plain, linkEmbed: (() => {}) as never }
		});
		expect(plain).not.toHaveBeenCalled();
	});
});

describe('the editor document', () => {
	it('loads a bare at-URI line as an embed and writes it back unchanged', () => {
		const text = `Before\n\n${tile}\n\nAfter`;
		const json = documentToEditor(parseRichText(text, { markdown: true }), isEmbed(embeds));
		expect(json.content?.[1]).toEqual({ type: 'linkEmbed', attrs: { url: tile } });
		expect(richTextToMarkdown(editorToDocument(json))).toBe(text);
		const plain = documentToEditor(parseRichText(`Hi\n${tile}`), isEmbed(embeds));
		expect(plain.content?.[1]).toEqual({ type: 'linkEmbed', attrs: { url: tile } });
		// Without such an embed it stays text.
		expect(
			documentToEditor(parseRichText(text, { markdown: true }), isEmbed(defaultLinkEmbeds))
				.content?.[1]
		).toMatchObject({ type: 'paragraph' });
	});

	it('saves only embeds with a valid URL or at-URI', () => {
		const doc = (url: unknown) =>
			editorToDocument({ type: 'doc', content: [{ type: 'linkEmbed', attrs: { url } }] }).children;
		expect(doc(tile)).toEqual([{ type: 'paragraph', children: [{ type: 'text', value: tile }] }]);
		// Any other target an embed took (`matchTarget`) is saved as the line it was: text.
		expect(doc(`${tile}?x`)).toEqual([
			{ type: 'paragraph', children: [{ type: 'text', value: `${tile}?x` }] }
		]);
		expect(doc('at://did:plc:x/ing.dasl.masl/a b')).toEqual([]);
		expect(doc('javascript:alert(1)')).toEqual([]);
		expect(doc(7)).toEqual([]);
	});
});

describe('tileLinkEmbed', () => {
	it('takes tile at-URIs by DID only', () => {
		const embed = tileLinkEmbed();
		expect(resolveLinkEmbed(tile, [embed])?.ref).toMatchObject({
			pointer: { did, rkey: '3n3p2o7y7g22o' }
		});
		expect(resolveLinkEmbed('at://alice.bsky.social/ing.dasl.masl/x', [embed])).toBeNull();
		expect(resolveLinkEmbed(`at://${did}/app.bsky.feed.post/x`, [embed])).toBeNull();
		expect(resolveLinkEmbed('https://example.com/ing.dasl.masl/x', [embed])).toBeNull();
		expect(embed.requests).toBe('app');
		expect(tileLinkEmbed().data).toBeUndefined();
	});

	it('loads the card ahead with the app’s loadCard', async () => {
		const loadCard = vi.fn(async () => ({ title: 'Protist' }));
		const doc = parseRichText(tile, { markdown: true });
		expect(await loadLinkEmbedData(doc, [tileLinkEmbed({ loadCard })])).toEqual({
			[tile]: { title: 'Protist' }
		});
		expect(loadCard).toHaveBeenCalledWith(parseTilePointer(tile), expect.anything());
	});

	async function page(options: Parameters<typeof tileLinkEmbed>[0], data: unknown) {
		const embed = tileLinkEmbed(options);
		await loadLinkEmbed(embed);
		return render(RichText, {
			props: {
				content: parseRichText(`Hi\n\n${tile}`, { markdown: true }),
				embeds: [embed],
				embedData: { [tile]: data }
			}
		}).body;
	}

	it('renders the card on the server, and nothing of the tile', async () => {
		const body = await page(
			{ loadCard: async () => null, authorHref: (d, handle) => `/profile/${handle ?? d}` },
			{ title: 'Protist', description: 'A cell', author: { did, handle: 'robin.example.com' } }
		);
		expect(body).toContain('Protist');
		expect(body).toContain('@robin.example.com');
		expect(body).toContain('href="/profile/robin.example.com"');
		expect(body).toContain('Play mini-app by @robin.example.com');
		expect(body).not.toContain('<iframe');
		expect(body).not.toContain('webtil.es');
	});

	it('falls back to the at-URI as text when there is no card', async () => {
		const body = await page({ loadCard: async () => null }, null);
		expect(body).toContain(tile);
		expect(body).not.toContain('Play mini-app');
		expect(body).not.toContain(`href="${tile}"`);
	});

	it('follows the app’s verdict', async () => {
		const body = await page(
			{
				loadCard: async () => null,
				verdict: () => ({ playable: false, reason: 'Blocked account' })
			},
			{ title: 'Protist' }
		);
		expect(body).toContain('Blocked account');
		expect(body).toMatch(/<button[^>]*disabled[^>]*aria-label="Play mini-app/);
	});

	it('keeps a block from the card, whatever the verdict says', async () => {
		for (const verdict of [() => ({}), () => ({ playable: true }), () => ({ warning: 'Loud' })]) {
			const body = await page(
				{ loadCard: async () => null, verdict },
				{ title: 'Protist', playable: false, reason: 'Blocked on the server' }
			);
			expect(body).toContain('Blocked on the server');
			// Neither Play nor, under a warning, Show.
			expect(body).not.toMatch(/<button(?![^>]*disabled)[^>]*aria-label="Play mini-app/);
			expect(body).not.toContain('>Show</button');
		}
		const warned = await page(
			{ loadCard: async () => null, verdict: () => ({ warning: 'Flashing lights' }) },
			{ title: 'Protist', warning: 'From the card' }
		);
		expect(warned).toContain('Flashing lights');
		expect(warned).toContain('>Show</button');
	});

	it('leaves out the card’s picture when the app asks for a click first', async () => {
		const embed = tileLinkEmbed({ loadCard: async () => null });
		await loadLinkEmbed(embed);
		const data = { title: 'Protist', image: 'https://cdn.example.com/protist.jpg' };
		const shown = (clickToLoad?: boolean) =>
			render(LinkEmbed, { props: { url: tile, embeds: [embed], data, clickToLoad } }).body;
		expect(shown()).toContain('src="https://cdn.example.com/protist.jpg"');
		expect(shown(true)).not.toContain('protist.jpg');
		expect(shown(true)).toContain('Protist');
		expect(shown(true)).not.toContain('Load mini-app');
	});

	it('renders a description’s compact card on the server, by the writer’s verdict', async () => {
		const seen: (string | undefined)[] = [];
		const embed = tileLinkEmbed({
			loadCard: async () => null,
			compact: true,
			verdict: (_pointer, _card, { by }) => {
				seen.push(by);
				return by === 'did:plc:known' ? {} : { pending: true };
			}
		});
		await loadLinkEmbed(embed);
		const shown = (by: string) =>
			render(RichText, {
				props: {
					text: `Today:\n${tile}`,
					detectLinks: true,
					embeds: [embed],
					embedData: { [tile]: { title: 'Protist', author: { did, handle: 'robin.example.com' } } },
					by
				}
			}).body;
		const known = shown('did:plc:known');
		expect(known).toContain('Protist');
		expect(known).toContain('Mini-app by @robin.example.com');
		expect(known).not.toContain('<dialog');
		// Not known yet: the card's room, and nothing of the tile.
		const pending = shown('did:plc:unknown');
		expect(pending).toContain('data-embed-pending');
		expect(pending).not.toContain('Protist');
		expect(seen).toEqual(['did:plc:known', 'did:plc:unknown']);
	});

	it('loads no card ahead while the verdict is pending or hidden, and asks it with the writer', async () => {
		const doc = parseRichText(tile, { markdown: true });
		const asked: (string | undefined)[] = [];
		let loads = 0;
		const embed = (answer: (by?: string) => object) =>
			tileLinkEmbed({
				loadCard: async () => (loads++, { title: 'Protist' }),
				verdict: (_pointer, card, { by }) => {
					asked.push(by);
					expect(card).toBeUndefined();
					return answer(by);
				}
			});
		// Not known on the server: left to the browser, which asks again once it is.
		expect(await loadLinkEmbedData(doc, [embed(() => ({ pending: true }))])).toEqual({});
		expect(await loadLinkEmbedData(doc, [embed(() => ({ hidden: true }))])).toEqual({});
		expect(
			await loadLinkEmbedData(doc, [
				embed(() => {
					throw new Error('broken');
				})
			])
		).toEqual({});
		expect(loads).toBe(0);
		const known = embed((by) => (by === 'did:plc:writer' ? {} : { pending: true }));
		expect(await loadLinkEmbedData(doc, [known], { by: 'did:plc:writer' })).toEqual({
			[tile]: { title: 'Protist' }
		});
		expect(loads).toBe(1);
		expect(asked.at(-1)).toBe('did:plc:writer');
	});

	it('is never put behind a load button, and its card is loaded ahead', async () => {
		const embed = tileLinkEmbed({ loadCard: async () => ({ title: 'Protist' }) });
		expect(isClickToLoad(embed, true)).toBe(false);
		const doc = parseRichText(tile, { markdown: true });
		expect(await loadLinkEmbedData(doc, [embed], { clickToLoad: true })).toEqual({
			[tile]: { title: 'Protist' }
		});
	});
});

describe('tileCardFrom', () => {
	const pointer = parseTilePointer(tile)!;

	it('asks the app’s endpoint, and only that, for the card', async () => {
		const fetch = vi.fn(async (url: RequestInfo | URL) => {
			expect(String(url)).toBe(`/api/tile-card?uri=${encodeURIComponent(tile)}`);
			return Response.json({
				title: 'Protist',
				image: 'javascript:alert(1)',
				author: { did, handle: 'robin.example.com', extra: 1 },
				playable: false,
				reason: 'Blocked account',
				more: 'ignored'
			});
		});
		expect(await tileCardFrom('/api/tile-card')(pointer, { fetch })).toEqual({
			title: 'Protist',
			author: { did, handle: 'robin.example.com' },
			playable: false,
			reason: 'Blocked account'
		});
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it('is null for no such tile, and throws when it could not be found out', async () => {
		const answer = (response: Response) =>
			tileCardFrom('/c?v=1')(pointer, {
				fetch: async (url) => {
					expect(String(url)).toContain('/c?v=1&uri=');
					return response;
				}
			});
		expect(await answer(new Response(null, { status: 404 }))).toBeNull();
		expect(await answer(new Response(null, { status: 400 }))).toBeNull();
		expect(await answer(Response.json(null))).toBeNull();
		await expect(answer(new Response(null, { status: 503 }))).rejects.toThrow();
	});
});

describe('loadTileCard', () => {
	const record = {
		uri: tile,
		value: {
			$type: 'ing.dasl.masl',
			tile: {
				name: '  Anatomy of a Protist ',
				description: 'An interactive diagram',
				icons: [{ src: '/icon.png' }],
				screenshots: [{ src: '/banner.png' }],
				resources: {
					'/banner.png': {
						src: {
							$type: 'blob',
							ref: { $link: 'bafkreig6wvn2shke5segarbtcfad6qnubnlmco7cuchmg2a63qbakct6f4' },
							mimeType: 'image/png'
						}
					},
					'/icon.png': {
						src: {
							$type: 'blob',
							ref: { $link: 'bafkreid6hc4fcy37dmxhntij264odsi77acnyqy6zamanqhjcuyiw26wxm' },
							mimeType: 'image/png'
						}
					}
				}
			}
		}
	};
	type Answer = (url: string, init?: RequestInit) => Response | undefined;
	const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
	const didDocument = (id: string, pds: string) => ({
		id,
		service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds }]
	});
	const answers = (pds = 'https://pds.example.com', found = true, override?: Answer) =>
		vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			// As workerd does.
			if (init?.redirect === 'error')
				throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');
			const custom = override?.(url, init);
			if (custom) return custom;
			if (url === `https://plc.directory/${did}`) return json(didDocument(did, pds));
			if (url.includes('app.bsky.actor.getProfile'))
				return json({ did, handle: 'robin.berjon.com' });
			if (url.startsWith(`${pds}/xrpc/com.atproto.repo.getRecord`))
				return found ? json(record) : json({ error: 'RecordNotFound' }, 400);
			return json({}, 500);
		});
	const card = (fetch: ReturnType<typeof answers>, uri = tile, timeout?: number) =>
		loadTileCard(parseTilePointer(uri)!, { fetch, timeout });
	const fetched = (fetch: ReturnType<typeof answers>) =>
		fetch.mock.calls.map(([url]) => String(url));

	it('reads the card from the record, as Workers allow', async () => {
		const fetch = answers();
		expect(await card(fetch)).toEqual({
			title: 'Anatomy of a Protist',
			description: 'An interactive diagram',
			image: `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/bafkreig6wvn2shke5segarbtcfad6qnubnlmco7cuchmg2a63qbakct6f4@jpeg`,
			author: { did, handle: 'robin.berjon.com' }
		});
		expect(fetched(fetch)).toContain(
			`https://pds.example.com/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=ing.dasl.masl&rkey=3n3p2o7y7g22o`
		);
		expect(fetch.mock.calls.every(([, init]) => init?.redirect === 'manual')).toBe(true);
	});

	it('is null for a missing record, and never fetches from a private PDS', async () => {
		expect(await card(answers(undefined, false))).toBeNull();
		for (const pds of [
			'http://127.0.0.1:2583',
			'https://localhost.',
			'https://pds.localhost.',
			'https://metadata.google.internal.',
			'https://pds.test',
			'https://x.onion',
			'https://10.0.0.1',
			'https://pds.example.com:8443'
		]) {
			const fetch = answers(pds);
			expect(await card(fetch)).toBeNull();
			expect(fetched(fetch).some((url) => url.includes('getRecord'))).toBe(false);
		}
	});

	it('reads did:web documents from public hosts only, and checks the document is theirs', async () => {
		const web = 'did:web:tiles.example.com';
		const fetch = answers(undefined, true, (url) =>
			url === 'https://tiles.example.com/.well-known/did.json'
				? json(didDocument(web, 'https://pds.example.com'))
				: undefined
		);
		expect(await card(fetch, `at://${web}/ing.dasl.masl/3n3p2o7y7g22o`)).toMatchObject({
			title: 'Anatomy of a Protist'
		});
		const other = answers(undefined, true, (url) =>
			url.startsWith('https://plc.directory/')
				? json(didDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', 'https://pds.example.com'))
				: undefined
		);
		expect(await card(other)).toBeNull();
		expect(fetched(other).some((url) => url.includes('getRecord'))).toBe(false);
	});

	it('follows no redirect', async () => {
		const moved = answers(undefined, true, (url) =>
			url.includes('getRecord')
				? new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/' } })
				: undefined
		);
		await expect(card(moved)).rejects.toThrow();
		expect(fetched(moved).some((url) => url.includes('127.0.0.1'))).toBe(false);
		const opaque = answers(undefined, true, (url) => {
			if (!url.includes('getRecord')) return undefined;
			const response = new Response(null, { status: 200 });
			Object.defineProperty(response, 'type', { value: 'opaqueredirect' });
			Object.defineProperty(response, 'status', { value: 0 });
			return response;
		});
		await expect(card(opaque)).rejects.toThrow();
	});

	it('stops reading a body over its limit', async () => {
		let pulled = 0;
		const endless = new ReadableStream<Uint8Array>({
			pull(controller) {
				pulled++;
				controller.enqueue(new Uint8Array(64 * 1024).fill(32));
			}
		});
		const fetch = answers(undefined, true, (url) =>
			url.includes('getRecord') ? new Response(endless, { status: 200 }) : undefined
		);
		expect(await card(fetch)).toBeNull();
		expect(pulled).toBeLessThan(40);
		const declared = answers(undefined, true, (url) =>
			url.includes('getRecord')
				? new Response('{}', { status: 200, headers: { 'content-length': '50000000' } })
				: undefined
		);
		expect(await card(declared)).toBeNull();
	});

	it('gives up after its timeout', async () => {
		const slow = vi.fn(
			(_: unknown, init?: RequestInit) =>
				new Promise<Response>((_, reject) =>
					init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
				)
		);
		const started = Date.now();
		await expect(
			loadTileCard(parseTilePointer(tile)!, { fetch: slow as never, timeout: 50, handle: false })
		).rejects.toThrow();
		expect(Date.now() - started).toBeLessThan(1000);
	});
});
