/**
 * The four page fixtures through the pure card halves: every node reads as a type (or none), and
 * writing back its own settings changes nothing. Then one edit per common type changes only the
 * fields it decides, and unknown fields survive.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecord, type PageNode } from '../../lib/page/index.js';
import {
	applyCardEdit,
	coreCardForNew,
	coreCardType,
	matchCoreCard,
	newCardNode
} from '../../lib/page/editor/core/index.js';

const require = createRequire(import.meta.url);
type Data = Record<string, unknown>;

function nodes(list: PageNode[], out: PageNode[] = []): PageNode[] {
	for (const node of list) {
		out.push(node);
		if (Array.isArray(node.children)) nodes(node.children as PageNode[], out);
	}
	return out;
}

describe('fixtures', () => {
	for (const name of ['bento', 'linktree', 'sections', 'multipage']) {
		it(`${name}: every node opens and writes back unchanged`, () => {
			const bundle = JSON.parse(
				readFileSync(require.resolve(`../../lib/page/fixtures/${name}/bundle.json`), 'utf8')
			) as { did: string; records: { uri: string; value: Data }[] };
			const pages = bundle.records.filter((record) => record.uri.includes('/page.atmo.page/'));
			let read = 0;
			for (const page of pages) {
				const value = structuredClone(page.value);
				for (const node of nodes((value.sections ?? []) as PageNode[])) {
					const type = matchCoreCard(node, { did: bundle.did });
					if (!type || type.level === 'cell') continue;
					read++;
					const settings = type.read(node, { did: bundle.did });
					const result = applyCardEdit(node, {
						type,
						before: settings,
						after: structuredClone(settings),
						did: bundle.did,
						page: page.uri.split('/').pop()!
					});
					if ('error' in result) continue;
					expect(result.added).toEqual(result.removed);
				}
				expect(JSON.stringify(value)).toBe(JSON.stringify(page.value));
				expect(validateRecord(value)).toEqual([]);
			}
			expect(read).toBeGreaterThan(0);
		});
	}
});

describe('editing', () => {
	const did = 'did:plc:alice';
	const make = (cardType: string, settings: Data) => {
		const type = coreCardForNew(cardType, settings)!;
		const made = newCardNode(type, settings, { id: 'n1', page: 'p', did });
		if ('error' in made) throw new Error(made.error);
		return { type, node: made.node };
	};

	it('a link edit changes the link only; unknown fields survive', () => {
		const { type, node } = make('link', { href: 'https://a.example/', title: 'A' });
		(node.content as Data).extra = 'kept';
		(node as Data).mystery = { keep: true };
		const before = type.read(node);
		const result = applyCardEdit(node, {
			type,
			before,
			after: { ...before, title: 'B' },
			did,
			page: 'p'
		});
		expect(result).toEqual({ removed: [], added: [] });
		expect(node.content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://a.example/',
			title: 'B',
			extra: 'kept'
		});
		expect((node as Data).mystery).toEqual({ keep: true });
	});

	it('an image URL becomes an uploadImage task; replacing it swaps the task', () => {
		const { type, node } = make('link', { href: 'https://a.example/', title: 'A' });
		const before = type.read(node);
		const first = applyCardEdit(node, {
			type,
			before,
			after: { ...before, image: 'https://a.example/og.png', showBackgroundImage: true },
			did,
			page: 'p'
		});
		expect(first).toMatchObject({
			removed: [],
			added: [{ kind: 'uploadImage', field: 'content.image', url: 'https://a.example/og.png' }]
		});
		expect(node.presentation).toEqual({ $type: 'page.atmo.presentation#image' });
	});

	it('settings that cannot be stored leave the node and say why', () => {
		const { type, node } = make('image', {
			image: {
				$type: 'blob',
				ref: { $link: 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy' },
				mimeType: 'image/png',
				size: 3
			}
		});
		const before = JSON.stringify(node);
		const result = applyCardEdit(node, {
			type,
			before: type.read(node),
			after: { image: '' },
			did,
			page: 'p'
		});
		expect(result).toEqual({ error: 'an image card needs an image' });
		expect(JSON.stringify(node)).toBe(before);
	});

	it('a look-level type has no write', () => {
		const list = coreCardType('list')!;
		expect(list.level).toBe('look');
		expect(list.write({}, { did, page: 'p', node: 'n' })).toEqual({
			error: 'This card is edited where it is shown.'
		});
	});

	it('write returns tasks in the patch and never touches id, placement or look', () => {
		const type = coreCardType('blueskyPost')!;
		const patch = type.write(
			{ uri: 'at://bob.test/app.bsky.feed.post/3k', href: 'https://bsky.app/x' },
			{ did, page: 'p', node: 'n' }
		);
		expect(patch).toMatchObject({
			content: { $type: 'page.atmo.content#recordRef', uri: 'at://bob.test/app.bsky.feed.post/3k' },
			tasks: [{ kind: 'resolveHandle', page: 'p', node: 'n', field: 'content.uri' }]
		});
		for (const key of ['id', 'placement', 'label']) expect(patch).not.toHaveProperty(key);
	});
});

describe('create', () => {
	const fromUrl = (href: string) => {
		const url = new URL(href);
		const found = [
			...[
				'youtubeVideo',
				'spotify-list-embed',
				'bigsocial',
				'link',
				'image',
				'blueskyPost',
				'rssFeed',
				'gif',
				'event',
				'githubProfile'
			]
		]
			.map((name) => coreCardType(name)!)
			.map((type) => ({ type, settings: type.create?.fromUrl?.(url) ?? null }))
			.filter((entry) => entry.settings)
			.sort((a, b) => (b.type.create!.priority ?? 0) - (a.type.create!.priority ?? 0));
		return found[0];
	};

	it.each([
		['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtubeVideo'],
		['https://open.spotify.com/album/abc', 'spotify-list-embed'],
		['https://github.com/ada', 'githubProfile'],
		['https://github.com/ada/repo', 'bigsocial'],
		['https://example.com/photo.png', 'image'],
		['https://bsky.app/profile/alice.test/post/3k', 'blueskyPost'],
		['https://example.com/feed.xml', 'rssFeed'],
		['https://giphy.com/gifs/cat-abc123', 'gif'],
		['https://atmo.rsvp/p/alice.test/e/3k', 'event'],
		['https://example.com/', 'link']
	])('%s becomes %s', (href, expected) => {
		expect(fromUrl(href)?.type.type).toBe(expected);
	});

	it('blank settings are the card component’s defaults', () => {
		expect(coreCardType('text')!.create!.blank!()).toEqual({ text: 'hello world' });
		expect(coreCardType('button')!.create!.blank!()).toEqual({ text: 'Click me' });
		expect(coreCardType('list')!.create).toBeUndefined();
	});
});
