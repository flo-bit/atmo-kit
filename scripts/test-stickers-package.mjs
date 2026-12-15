import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compile } from 'svelte/compiler';
import * as data from '@atmo-dev/kit/stickers-data';
import * as render from '@atmo-dev/kit/stickers-render';

const read = (url) => readFileSync(url, 'utf8');
/** Every relative module reachable from a built entry. */
function graph(entry, seen = new Set()) {
	if (seen.has(entry.href)) return seen;
	seen.add(entry.href);
	for (const [, path] of read(entry).matchAll(/(?:from|import)\s*['"]([^'"]+)['"]/g))
		if (path.startsWith('.')) graph(new URL(path, entry), seen);
		else seen.add(path);
	return seen;
}

test('the packaged sticker components are a standalone Svelte entry with public declarations', () => {
	const entry = new URL(import.meta.resolve('@atmo-dev/kit/stickers'));
	assert.equal(entry.href, new URL('../dist/stickers.js', import.meta.url).href);
	const source = read(entry);
	const main = read(new URL(import.meta.resolve('@atmo-dev/kit')));
	const types = read(new URL('stickers.d.ts', entry));
	for (const name of [
		'StickerPicker',
		'Sticker',
		'StickerMaterialPicker',
		'StickerBook',
		'StickerPage',
		'StickerPocket',
		'BookskySticker'
	]) {
		assert.match(source, new RegExp(`default as ${name} .*stickers/${name}\\.svelte`));
		assert.doesNotMatch(main, new RegExp(`\\b${name}\\b`));
		const component = read(new URL(`stickers/${name}.svelte`, entry));
		for (const generate of ['client', 'server']) compile(component, { generate });
	}
	for (const name of ['Rendition', 'Selection', 'Option', 'Query', 'Provider', 'PickerProps']) {
		assert.match(types, new RegExp(`export type Sticker${name}\\b`));
	}
	assert.match(types, /export type \{ StickerPageController \}/);
	// The book's value and item types reach the component entry through the data entry.
	const bookTypes = read(new URL('stickers/book.d.ts', entry));
	for (const name of ['StickerBookValue', 'StickerBookItem', 'StickerBookPlacement'])
		assert.match(bookTypes, new RegExp(`export type ${name}\\b`));
	const dataTypes = read(new URL('stickers-data.d.ts', entry));
	assert.match(
		dataTypes,
		/type StickerBookItem,[^}]*type StickerBookValue \} from '\.\/stickers\/book\.js'/
	);
	const bookProps = read(new URL('stickers/StickerBook.svelte.d.ts', entry));
	for (const prop of [
		'book: StickerBookValue',
		'stickers: readonly StickerBookItem[]',
		'editable?: boolean',
		'onchange?:',
		'oninspect?:'
	])
		assert.ok(bookProps.includes(prop), prop);
	assert.match(types, /export \* from '\.\/stickers-data\.js'/);
	assert.match(types, /export \* from '\.\/stickers-render\.js'/);
});

test('sticker data reads records in plain Node without Svelte or DOM code', () => {
	const entry = new URL(import.meta.resolve('@atmo-dev/kit/stickers-data'));
	const modules = [...graph(entry)];
	assert.deepEqual(
		modules.filter((id) => !id.startsWith('file:')),
		['@atcute/lexicons/syntax']
	);
	assert.ok(modules.every((id) => !id.endsWith('.svelte')));
	for (const id of modules.filter((id) => id.startsWith('file:')))
		assert.doesNotMatch(read(new URL(id)), /\b(document|window|fetch)\b/);

	assert.equal(data.stickerMaterials.length, 12);
	for (const name of data.stickerMaterials)
		assert.equal(data.readStickerMaterial(data.stickerMaterialRecipes[name]), name);
	const blob = {
		$type: 'blob',
		ref: { $link: 'bafkreibjx4bhvegq5h5e7qyzjf75wykbovvkowvtl5rvl2apneqhw5tvlu' },
		mimeType: 'image/png',
		size: 2048
	};
	const item = data.readBluemojiItem(
		'at://did:plc:abcdefghijklmnopqrstuvwx/blue.moji.collection.item/star',
		'bafyreibjx4bhvegq5h5e7qyzjf75wykbovvkowvtl5rvl2apneqhw5tvlu',
		{
			$type: 'blue.moji.collection.item',
			name: ':star:',
			material: { finish: 'glitter', flake: 'star4' },
			formats: { $type: 'blue.moji.collection.item#formats_v1', png_128: blob }
		}
	);
	assert.equal(item.material, 'Sparkle');
	assert.equal(data.selectBluemojiRendition(item.renditions).size, 'inline');
	assert.equal(data.stickerSelection(item).rendition.cid, blob.ref.$link);
	// Sticker book edits run in plain Node and keep what they do not know.
	const grant = {
		uri: 'at://did:plc:abcdefghijklmnopqrstuvwx/app.booksky.sticker.grant/a',
		cid: 'c'
	};
	const sticker = { grant, src: '/a.png', alt: 'A', name: 'A' };
	const record = Object.freeze({ $type: 'app.booksky.sticker.book', pages: Object.freeze([]) });
	const placed = data.placeSticker(data.addPage(record), 0, sticker, { x: 5000.4, y: 20000 });
	assert.deepEqual(placed, {
		$type: 'app.booksky.sticker.book',
		pages: [{ placements: [{ grant, x: 5000, y: 10000 }] }]
	});
	assert.deepEqual(data.stickerBookPocket(placed, [sticker]), []);
	assert.equal(data.stickerBookPocket(record, [sticker]).length, 1);
	assert.equal(data.sameStickerRef(grant, { ...grant, cid: 'other' }), false);
	assert.deepEqual(
		[
			data.STICKER_BOOK_LIMITS.pages,
			data.STICKER_BOOK_LIMITS.placements,
			data.STICKER_BOOK_LIMITS.favorites
		],
		[50, 200, 5]
	);
	const types = read(new URL('stickers/data.d.ts', entry));
	for (const name of ['BluemojiItem', 'BluemojiRenditions', 'StickerMaterial'])
		assert.match(types, new RegExp(`export type ${name}\\b`));

	// Booksky designs: read on the server, drawn or left to their preview on the client.
	const design = {
		$type: 'app.booksky.sticker.design',
		art: { $type: 'app.booksky.sticker.defs#emojiArt', emoji: '🎂' },
		finish: 'dotGlitter',
		renderer: 1,
		edge: 'white'
	};
	assert.deepEqual(data.readBookskyLook(design).look, {
		art: 'emoji',
		renderer: 1,
		material: undefined,
		base: 'print',
		gloss: 0,
		glitter: 'sequins',
		tinted: false,
		density: 1,
		edge: 'white',
		edgeWidth: data.BOOKSKY_EDGE,
		cut: 'shape'
	});
	assert.match(data.readBookskyLook({ ...design, renderer: 3 }).reason, /renderer 3/);
	assert.equal(data.BOOKSKY_RENDERER, 2);
	assert.deepEqual(data.stickerDesignRecipe('Gloss'), { finish: 'vinyl' });
	assert.equal(
		data.stickerCdnUrl('did:plc:abcdefghijklmnopqrstuvwx', blob.ref.$link, 'thumbnail'),
		`https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:abcdefghijklmnopqrstuvwx/${blob.ref.$link}@webp`
	);
	assert.match(read(new URL('stickers/booksky.d.ts', entry)), /export type BookskyLook\b/);
	// Book items and the shared Sticker take a Booksky look and draw it with the same renderer.
	assert.match(read(new URL('stickers/book.d.ts', entry)), /booksky\?: \{\s*look: BookskyLook;/);
	const shared = read(new URL('stickers/Sticker.svelte', entry));
	assert.match(shared, /createBookskySurface/);
	assert.match(read(new URL('stickers/Sticker.svelte.d.ts', entry)), /booksky\?:/);
});

test('the sticker renderer imports on the server with no dependencies', () => {
	const entry = new URL(import.meta.resolve('@atmo-dev/kit/stickers-render'));
	const modules = [...graph(entry)];
	assert.deepEqual(
		modules.filter((id) => !id.startsWith('file:')),
		['@atcute/lexicons/syntax']
	);
	assert.ok(modules.every((id) => !id.endsWith('.svelte')));
	for (const name of [
		'renderSticker',
		'createStickerSurface',
		'laminateSticker',
		'lightSticker',
		'peelSticker',
		'curlSticker',
		'createBookskySurface'
	])
		assert.equal(typeof render[name], 'function');
	assert.deepEqual(render.STICKER_REST_LIGHT, { x: -0.08, y: 0 });
	const types = read(new URL('stickers/surface.d.ts', entry));
	for (const name of ['StickerRegion', 'StickerRenderOptions', 'StickerArtwork', 'StickerLight'])
		assert.match(types, new RegExp(`export type ${name}\\b`));
});
