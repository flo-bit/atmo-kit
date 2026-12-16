import { expect, it } from 'vitest';
import {
	BOOKSKY_EDGE,
	readBookskyLook,
	stickerCdnUrl,
	stickerDesignRecipe,
	stickerMaterials
} from '../lib/stickers-data.js';

const DEFS = 'app.booksky.sticker.defs#';
const blob = (link: string) => ({
	$type: 'blob',
	ref: { $link: link },
	mimeType: 'image/png',
	size: 10
});
const design = (extra: Record<string, unknown> = {}) => ({
	$type: 'app.booksky.sticker.design',
	name: 'Apple',
	art: { $type: `${DEFS}builtinArt`, art: 'apple' },
	finish: 'vinyl',
	renderer: 1,
	edge: 'white',
	cut: 'shape',
	outline: true,
	image: blob('clean'),
	preview: blob('finished'),
	...extra
});
const look = (extra?: Record<string, unknown>) => readBookskyLook(design(extra)).look;
const reason = (extra?: Record<string, unknown>) => readBookskyLook(design(extra)).reason;

it('reads every published finish as its own stack of layers', () => {
	expect(look()).toMatchObject({ base: 'print', gloss: 1, art: 'builtin' });
	expect(look()?.glitter).toBeUndefined();
	expect(look({ finish: 'foil' })).toMatchObject({ base: 'foil', gloss: 0 });
	expect(look({ finish: 'holo' })).toMatchObject({ base: 'holo', gloss: 1 });
	expect(look({ finish: 'washi' })).toMatchObject({ base: 'washi', gloss: 0 });
	expect(look({ finish: 'glitter' })).toMatchObject({ glitter: 'prism', tinted: false });
	expect(look({ finish: 'coloredGlitter' })).toMatchObject({ glitter: 'prism', tinted: true });
	// Round sequins, never the four-pointed stars of Sparkle.
	const dots = look({ finish: 'dotGlitter' });
	expect(dots).toMatchObject({ glitter: 'sequins', base: 'print', density: 1 });
	expect(dots?.material).toBeUndefined();
	expect(reason({ finish: 'velvet' })).toBe('Unknown finish.');
});

it('lets custom layers replace the finish: base, gloss, glitter shape, density and tint', () => {
	expect(
		look({
			finish: 'glitter',
			layers: { base: 'foil', glitter: 'hex', density: 40, gloss: 60, tinted: true }
		})
	).toMatchObject({ base: 'foil', glitter: 'hex', density: 0.4, gloss: 0.6, tinted: true });
	// Absent fields mean none of that layer, whatever the finish says.
	const bare = look({ finish: 'holo', layers: {} });
	expect(bare).toMatchObject({ base: 'print', gloss: 0, density: 1, tinted: false });
	expect(bare?.glitter).toBeUndefined();
	// An unknown finish name is fine when the layers say what it is.
	expect(look({ finish: 'velvet', layers: { base: 'washi' } })?.base).toBe('washi');
	for (const layers of [
		{ base: 'chrome' },
		{ glitter: 'stars' },
		{ gloss: 101 },
		{ density: -1 },
		{ density: 0.5 },
		{ tinted: 'yes' },
		'prism'
	])
		expect(reason({ layers }), JSON.stringify(layers)).toBe('Unknown layers.');
});

it('reads white die-cut edges, custom widths and dot cuts', () => {
	expect(look()).toMatchObject({ edge: 'white', edgeWidth: BOOKSKY_EDGE, cut: 'shape' });
	expect(look({ renderer: 2, edgeWidth: 28 })).toMatchObject({ edge: 'white', edgeWidth: 0.028 });
	expect(look({ edge: 'none', cut: 'dot', finish: 'washi' })).toMatchObject({
		edge: 'none',
		cut: 'dot'
	});
	expect(reason({ edge: undefined })).toBe('No stated edge.');
	expect(reason({ edge: 'gold' })).toBe('No stated edge.');
	expect(reason({ cut: 'square' })).toBe('Unknown cut.');
	expect(reason({ renderer: 2, edgeWidth: 151 })).toBe('Unknown edge width.');
	expect(reason({ renderer: 1, edgeWidth: 28 })).toMatch(/renderer 2/);
	expect(reason({ renderer: 2, edge: 'none', edgeWidth: 28 })).toMatch(/white edge/);
});

it('keeps the preview for art and renderers that one clean image cannot reproduce', () => {
	expect(reason({ art: { $type: `${DEFS}builtinArt`, art: 'portrait' } })).toMatch(/portrait/i);
	expect(reason({ art: { $type: `${DEFS}builtinArt`, art: 'bookClub' } })).toMatch(/built-in/);
	expect(reason({ art: { $type: `${DEFS}builtinArt`, art: 'someNewPicture' } })).toMatch(
		/built-in/
	);
	expect(reason({ art: { $type: `${DEFS}videoArt` } })).toBe('Unknown kind of art.');
	// The sandbox's undocumented renderer 3, and anything newer.
	expect(reason({ renderer: 3 })).toBe('Needs Booksky renderer 3.');
	expect(reason({ renderer: 0 })).toBe('No renderer version.');
	expect(reason({ renderer: '1' })).toBe('No renderer version.');
	expect(readBookskyLook(null).reason).toBe('Not a sticker design.');
	expect(readBookskyLook({ ...design(), $type: 'blue.moji.collection.item' }).reason).toBe(
		'Not a sticker design.'
	);
	expect(look({ art: { $type: `${DEFS}emojiArt`, emoji: '🎂' } })?.art).toBe('emoji');
});

it('recognises exactly the twelve Atmo presets, and nothing that only resembles one', () => {
	const image = blob('clean');
	const atmo = (material: (typeof stickerMaterials)[number], extra = {}) =>
		look({
			art: { $type: `${DEFS}imageArt`, image, alt: '' },
			image,
			edge: 'none',
			outline: false,
			...stickerDesignRecipe(material),
			...extra
		});
	for (const material of stickerMaterials) expect(atmo(material)?.material).toBe(material);
	expect(stickerDesignRecipe('Matte')).toEqual({
		finish: 'vinyl',
		layers: { base: 'print', gloss: 0 }
	});
	// Still drawn, but from its layers: a white edge, another clean image, a newer renderer.
	for (const extra of [
		{ edge: 'white' },
		{ image: blob('other') },
		{ cut: 'dot' },
		{ outline: true },
		{ renderer: 2 },
		{ color: '#123456' }
	]) {
		const read = atmo('Gold', extra);
		expect(read, JSON.stringify(extra)).toBeDefined();
		expect(read?.material, JSON.stringify(extra)).toBeUndefined();
		expect(read?.base).toBe('foil');
	}
	// Booksky's own foil takes the picture's colour, so it is never one of Atmo's three metals.
	expect(look({ finish: 'foil', color: '#E2B93B', edge: 'none' })?.material).toBeUndefined();
});

it('builds CDN addresses without touching the network', () => {
	const did = 'did:plc:abcdefghijklmnopqrstuvwx',
		cid = 'bafkreibjx4bhvegq5h5e7qyzjf75wykbovvkowvtl5rvl2apneqhw5tvlu';
	expect(stickerCdnUrl(did, cid)).toBe(
		`https://cdn.bsky.app/img/feed_fullsize/plain/${did}/${cid}@webp`
	);
	expect(stickerCdnUrl(did, cid, 'full')).toBe(stickerCdnUrl(did, cid));
	expect(stickerCdnUrl(did, cid, 'thumbnail')).toBe(
		`https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${cid}@webp`
	);
});
