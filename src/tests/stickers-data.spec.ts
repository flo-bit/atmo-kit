import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { Sticker, StickerMaterialPicker } from '../lib/stickers.js';
import {
	isAnimatedWebp,
	parseBluemojiItemUri,
	readBluemojiItem,
	readStickerMaterial,
	selectBluemojiRendition,
	stickerMaterialOf,
	stickerMaterialRecipes,
	stickerMaterials,
	stickerOption,
	stickerSelection
} from '../lib/stickers-data.js';
import * as renderer from '../lib/stickers-render.js';

const uri = 'at://did:plc:abcdefghijklmnopqrstuvwx/blue.moji.collection.item/cat';
const cid = 'bafyreibjx4bhvegq5h5e7qyzjf75wykbovvkowvtl5rvl2apneqhw5tvlu';
const link = (letter: string) => 'bafkrei' + letter.repeat(51) + 'a';
const blob = (letter: string, mimeType = 'image/png', size = 1024) => ({
	$type: 'blob',
	ref: { $link: link(letter) },
	mimeType,
	size
});
const raw = {
	$type: 'blue.moji.collection.item',
	name: ':party-cat:',
	alt: '  A cat in a party hat ',
	formats: {
		$type: 'blue.moji.collection.item#formats_v1',
		png_128: blob('a'),
		original: blob('c', 'image/webp')
	},
	stickerFormats: {
		$type: 'blue.moji.collection.item#stickerFormats_v0',
		webp_512: blob('b', 'image/webp')
	}
};

describe('material recipes', () => {
	it('lists all twelve finishes with Matte first and round-trips every recipe', () => {
		expect(stickerMaterials).toEqual([
			'Matte',
			'Gloss',
			'Washi',
			'Pearl',
			'Gold',
			'Silver',
			'Rose Gold',
			'Holo',
			'Glitter',
			'Prismatic',
			'Confetti',
			'Sparkle'
		]);
		for (const name of stickerMaterials) {
			const stored = JSON.parse(JSON.stringify({ material: stickerMaterialRecipes[name] }));
			expect(readStickerMaterial(stored.material)).toBe(name);
		}
	});

	it('maps neighbouring Booksky recipes to the nearest preset and unknowns to Matte', () => {
		for (const [recipe, expected] of [
			[{ finish: 'foil' }, 'Silver'],
			[{ finish: 'foil', color: '#E8B44B' }, 'Gold'],
			[{ finish: 'foil', color: '#123456' }, 'Silver'],
			[{ finish: 'holo', layers: { base: 'holo', gloss: 80 } }, 'Holo'],
			[{ finish: 'dotGlitter' }, 'Glitter'],
			[{ finish: 'glitter', flake: 'star4', layers: { glitter: 'hex' } }, 'Confetti'],
			[{ finish: 'glitter', flake: 'heart' }, 'Glitter'],
			[{ finish: 'sequins' }, 'Matte'],
			[{ unexpected: true }, 'Matte'],
			['Gold', 'Matte'],
			[null, 'Matte'],
			[[{ finish: 'foil' }], 'Matte']
		] as const)
			expect(readStickerMaterial(recipe), JSON.stringify(recipe)).toBe(expected);
		expect(stickerMaterialOf('Rose Gold')).toBe('Rose Gold');
		expect(stickerMaterialOf('3D')).toBe('Matte');
		expect(stickerMaterialOf({ finish: 'foil' })).toBe('Matte');
	});
});

describe('Bluemoji items', () => {
	it('reads identity, text, material and renditions from a record', () => {
		const item = readBluemojiItem(uri, cid, { ...raw, material: { finish: 'vinyl' } })!;
		expect(item).toMatchObject({
			uri,
			cid,
			did: 'did:plc:abcdefghijklmnopqrstuvwx',
			rkey: 'cat',
			name: 'party cat',
			alt: 'A cat in a party hat',
			material: 'Gloss',
			adultOnly: false,
			labels: []
		});
		expect(item.renditions.sticker?.ref.$link).toBe(link('b'));
		expect(item.renditions.inline?.mimeType).toBe('image/png');
		expect(item.renditions.original?.ref.$link).toBe(link('c'));
		expect(readBluemojiItem(uri, cid, raw)?.material).toBe('Matte');
	});

	it('rejects foreign collections, handles, bad CIDs and unusable renditions', () => {
		expect(parseBluemojiItemUri(uri.replace('collection.item', 'packs.pack'))).toBeUndefined();
		expect(parseBluemojiItemUri('at://example.com/blue.moji.collection.item/cat')).toBeUndefined();
		expect(parseBluemojiItemUri(uri + '/extra')).toBeUndefined();
		expect(readBluemojiItem(uri, 'nope', raw)).toBeUndefined();
		expect(readBluemojiItem(uri, cid, { ...raw, $type: 'app.bsky.feed.post' })).toBeUndefined();
		expect(readBluemojiItem(uri, cid, { ...raw, stickerFormats: {} })).toBeUndefined();
		expect(readBluemojiItem(uri, cid, { ...raw, copyOf: 'https://example.com' })).toBeUndefined();
		const oversized = { ...raw.stickerFormats, webp_512: blob('b', 'image/webp', 512_001) };
		expect(readBluemojiItem(uri, cid, { ...raw, stickerFormats: oversized })).toBeUndefined();
		const mislabeled = { ...raw.formats, png_128: blob('a', 'image/svg+xml') };
		const inlineOnly = { ...raw, stickerFormats: undefined };
		expect(readBluemojiItem(uri, cid, { ...inlineOnly, formats: mislabeled })).toBeUndefined();
		expect(readBluemojiItem(uri, cid, inlineOnly)?.renditions.sticker).toBeUndefined();
		const legacy = {
			$type: 'blue.moji.collection.item#formats_v0',
			png_128: blob('a', 'image/png', 200_000)
		};
		expect(readBluemojiItem(uri, cid, { ...inlineOnly, formats: legacy })).toBeDefined();
		expect(
			readBluemojiItem(uri, cid, {
				...inlineOnly,
				formats: { ...legacy, $type: raw.formats.$type }
			})
		).toBeUndefined();
	});

	it('fails closed on adult and self-labelled items unless the app opts in', () => {
		const labelled = { ...raw, labels: { values: [{ val: 'porn' }] } };
		expect(readBluemojiItem(uri, cid, { ...raw, adultOnly: true })).toBeUndefined();
		expect(readBluemojiItem(uri, cid, labelled)).toBeUndefined();
		expect(readBluemojiItem(uri, cid, { ...raw, labels: {} })).toBeUndefined();
		expect(readBluemojiItem(uri, cid, { ...raw, labels: { values: [] } })).toBeDefined();
		expect(readBluemojiItem(uri, cid, labelled, { sensitive: true })?.labels).toEqual(['porn']);
		expect(
			readBluemojiItem(uri, cid, { ...raw, adultOnly: true }, { sensitive: true })?.adultOnly
		).toBe(true);
		expect(
			readBluemojiItem(uri, cid, { ...raw, labels: { values: ['porn'] } }, { sensitive: true })
		).toBeUndefined();
	});

	it('selects the nearest rendition and builds picker references without URLs', () => {
		const item = readBluemojiItem(uri, cid, raw)!;
		const { renditions } = item;
		expect(selectBluemojiRendition(renditions)?.size).toBe('sticker');
		expect(selectBluemojiRendition(renditions, 'inline')?.size).toBe('inline');
		expect(selectBluemojiRendition(renditions, 'original')?.size).toBe('original');
		expect(selectBluemojiRendition({ inline: renditions.inline })?.size).toBe('inline');
		expect(selectBluemojiRendition({ sticker: renditions.sticker }, 'inline')?.size).toBe(
			'sticker'
		);
		expect(selectBluemojiRendition({ original: renditions.original }, 'inline')).toBeUndefined();
		expect(selectBluemojiRendition({})).toBeUndefined();

		const sticker = { cid: link('b'), mimeType: 'image/webp' };
		const inline = { cid: link('a'), mimeType: 'image/png' };
		expect(stickerSelection(item)).toEqual({
			uri,
			cid,
			name: 'party cat',
			alt: 'A cat in a party hat',
			sticker,
			inline,
			rendition: sticker
		});
		const option = stickerOption(item, 'https://cdn.example/cat.webp')!;
		expect(option.previewUrl).toBe('https://cdn.example/cat.webp');
		expect(option).not.toHaveProperty('rendition');
		expect(stickerOption(item, '')).toBeUndefined();
		expect(stickerSelection({ ...item, renditions: { original: renditions.original } })).toBe(
			undefined
		);
	});

	it('detects animated WebP from its header only', () => {
		const header = (flags: number, chunk = 'VP8X') =>
			Uint8Array.from([
				...[...'RIFF'].map((c) => c.charCodeAt(0)),
				0,
				0,
				0,
				0,
				...[...('WEBP' + chunk)].map((c) => c.charCodeAt(0)),
				10,
				0,
				0,
				0,
				flags
			]);
		expect(isAnimatedWebp(header(2))).toBe(true);
		expect(isAnimatedWebp(header(0x12))).toBe(true);
		expect(isAnimatedWebp(header(0x10))).toBe(false);
		expect(isAnimatedWebp(header(2, 'VP8L'))).toBe(false);
		expect(isAnimatedWebp(header(2).subarray(0, 20))).toBe(false);
		expect(isAnimatedWebp(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
	});
});

describe('server rendering', () => {
	it('imports the renderer without a DOM and renders a plain accessible image', () => {
		expect(typeof renderer.renderSticker).toBe('function');
		expect(typeof renderer.laminateSticker).toBe('function');
		const { body } = render(Sticker, {
			props: { src: 'https://cdn.example/cat.webp', alt: 'Cat', material: 'Gold', tilt: true }
		});
		expect(body).toContain('src="https://cdn.example/cat.webp"');
		expect(body).toContain('alt="Cat"');
		expect(body).toContain('referrerpolicy="no-referrer"');
		expect(body).not.toContain('data-sticker-layer');
	});

	it('renders every material as a labelled toggle', () => {
		const { body } = render(StickerMaterialPicker, { props: { value: 'Holo' } });
		expect(body.match(/<button/g)).toHaveLength(12);
		expect(body.match(/aria-pressed="true"/g)).toHaveLength(1);
		expect(body).toContain('aria-label="Material"');
	});
});
