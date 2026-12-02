import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import LinkEmbed from '../lib/components/LinkEmbed.svelte';
import RichText from '../lib/components/RichText.svelte';
import { defaultLinkEmbeds } from '../lib/embeds/defaults.js';
import { linkEmbedUrls, loadLinkEmbedData, loadLinkEmbed } from '../lib/embeds/load.js';
import { resolveLinkEmbed } from '../lib/embeds/resolve.js';
import type { LinkEmbed as Definition } from '../lib/embeds/types.js';
import { documentToEditor, editorToDocument } from '../lib/editor/document.js';
import { isBareAtUri, paragraphParts, parseRichText, richTextToMarkdown } from '../lib/richtext.js';
import { loadTileCard } from '../lib/tiles/card.js';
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
			? paragraphParts(block.children, isEmbed(list)).map(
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
		['at://alice.bsky.social/app.bsky.feed.post/3k', 'at://alice.bsky.social/app.bsky.feed.post/3k']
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
		expect(embed.requests).toBeUndefined();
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
	const answers = (pds = 'https://pds.example.com', found = true) =>
		vi.fn(async (input: string | URL | Request) => {
			const url = String(input);
			const json = (value: unknown, status = 200) =>
				new Response(JSON.stringify(value), { status });
			if (url === `https://plc.directory/${did}`)
				return json({
					id: did,
					service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds }]
				});
			if (url.includes('app.bsky.actor.getProfile'))
				return json({ did, handle: 'robin.berjon.com' });
			if (url.startsWith(`${pds}/xrpc/com.atproto.repo.getRecord`))
				return found ? json(record) : json({ error: 'RecordNotFound' }, 400);
			return json({}, 500);
		});

	it('reads the card from the record', async () => {
		const fetch = answers();
		expect(await loadTileCard(parseTilePointer(tile)!, { fetch })).toEqual({
			title: 'Anatomy of a Protist',
			description: 'An interactive diagram',
			image: `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/bafkreig6wvn2shke5segarbtcfad6qnubnlmco7cuchmg2a63qbakct6f4@jpeg`,
			author: { did, handle: 'robin.berjon.com' }
		});
		expect(fetch.mock.calls.map(([url]) => String(url))).toContain(
			`https://pds.example.com/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=ing.dasl.masl&rkey=3n3p2o7y7g22o`
		);
	});

	it('is null for a missing record, and never fetches from a private PDS', async () => {
		expect(
			await loadTileCard(parseTilePointer(tile)!, { fetch: answers(undefined, false) })
		).toBeNull();
		const local = answers('http://127.0.0.1:2583');
		expect(await loadTileCard(parseTilePointer(tile)!, { fetch: local })).toBeNull();
		expect(local.mock.calls.some(([url]) => String(url).includes('127.0.0.1'))).toBe(false);
	});
});
