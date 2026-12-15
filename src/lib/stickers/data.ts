import { isCanonicalResourceUri, isCid, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
import type { StickerOption, StickerRendition, StickerSelection } from '../stickers.js';

export const BLUEMOJI_ITEM = 'blue.moji.collection.item';
const INLINE = `${BLUEMOJI_ITEM}#formats_v1`;
const LEGACY_INLINE = `${BLUEMOJI_ITEM}#formats_v0`;
const STICKER = `${BLUEMOJI_ITEM}#stickerFormats_v0`;

/** Longest edge in pixels and blob size cap in bytes for each Bluemoji rendition. */
export const BLUEMOJI_FORMATS = {
	inline: { edge: 128, bytes: 128_000 },
	sticker: { edge: 512, bytes: 512_000 },
	original: { edge: 2048, bytes: 1_000_000 }
} as const;
export type BluemojiSize = keyof typeof BLUEMOJI_FORMATS;
export type StickerMime = StickerRendition['mimeType'];
export type BluemojiBlob = {
	$type: 'blob';
	ref: { $link: string };
	mimeType: StickerMime;
	size: number;
};
export type BluemojiRenditions = Partial<Record<BluemojiSize, BluemojiBlob>>;

/**
 * Atmo's `material` extension on `blue.moji.collection.item`, written with Booksky design
 * finishes. Matte is uncoated and has no recipe.
 */
export const stickerMaterialRecipes = {
	Matte: undefined,
	Gloss: { finish: 'vinyl' },
	Washi: { finish: 'washi' },
	Pearl: { finish: 'holo', layers: { base: 'holo', gloss: 35 } },
	Gold: { finish: 'foil', color: '#e8b44b' },
	Silver: { finish: 'foil', color: '#c4ccda' },
	'Rose Gold': { finish: 'foil', color: '#e8a08f' },
	Holo: { finish: 'holo' },
	Glitter: { finish: 'glitter' },
	Prismatic: { finish: 'glitter', layers: { glitter: 'prism' } },
	Confetti: { finish: 'glitter', layers: { glitter: 'hex', density: 14, gloss: 100 } },
	Sparkle: { finish: 'glitter', flake: 'star4' }
} as const;
export type StickerMaterial = keyof typeof stickerMaterialRecipes;
export const stickerMaterials = Object.keys(stickerMaterialRecipes) as StickerMaterial[];

function object(input: unknown): Record<string, unknown> | undefined {
	return input !== null && typeof input === 'object' && !Array.isArray(input)
		? (input as Record<string, unknown>)
		: undefined;
}

/** A known material name, or Matte for anything else. */
export function stickerMaterialOf(value: unknown): StickerMaterial {
	return stickerMaterials.find((name) => name === value) ?? 'Matte';
}

/** The preset a record's `material` recipe is closest to. Unknown finishes are Matte. */
export function readStickerMaterial(value: unknown): StickerMaterial {
	const recipe = object(value);
	const layers = object(recipe?.layers);
	switch (recipe?.finish) {
		case 'vinyl':
			return 'Gloss';
		case 'washi':
			return 'Washi';
		case 'holo':
			return layers?.base === 'holo' && layers.gloss === 35 ? 'Pearl' : 'Holo';
		case 'foil': {
			const color = typeof recipe.color === 'string' ? recipe.color.toLowerCase() : '';
			if (color === stickerMaterialRecipes.Gold.color) return 'Gold';
			if (color === stickerMaterialRecipes['Rose Gold'].color) return 'Rose Gold';
			return 'Silver';
		}
		case 'dotGlitter':
			return 'Glitter';
		case 'glitter':
			if (layers?.glitter === 'prism') return 'Prismatic';
			if (layers?.glitter === 'hex') return 'Confetti';
			if (!layers && recipe.flake === 'star4') return 'Sparkle';
			return 'Glitter';
		default:
			return 'Matte';
	}
}

export type BluemojiItem = {
	uri: string;
	cid: string;
	did: string;
	rkey: string;
	name: string;
	alt: string;
	copyOf?: string;
	material: StickerMaterial;
	/** Only ever true or non-empty when read with `sensitive: true`. */
	adultOnly: boolean;
	labels: string[];
	renditions: BluemojiRenditions;
};

export function parseBluemojiItemUri(uri: unknown) {
	if (typeof uri !== 'string' || !isCanonicalResourceUri(uri)) return;
	const { repo, collection, rkey } = parseCanonicalResourceUri(uri);
	if (collection === BLUEMOJI_ITEM) return { did: repo as string, rkey: rkey as string };
}

export const bluemojiName = (name: string) => name.replace(/^:|:$/g, '').replace(/[-_]+/g, ' ');

export function readBluemojiBlob(
	input: unknown,
	types: readonly StickerMime[],
	limit: number
): BluemojiBlob | undefined {
	const blob = object(input);
	if (
		!blob ||
		blob.$type !== 'blob' ||
		!isCid(object(blob.ref)?.$link) ||
		!types.includes(blob.mimeType as StickerMime) ||
		typeof blob.size !== 'number' ||
		!Number.isInteger(blob.size) ||
		blob.size < 1 ||
		blob.size > limit
	)
		return;
	return blob as BluemojiBlob;
}

/** The usable renditions of an item record. A declared but unusable 512px rendition is an error. */
export function readBluemojiRenditions(
	record: Record<string, unknown>
): BluemojiRenditions | undefined {
	const inline = object(record.formats);
	const sticker = object(record.stickerFormats);
	if (
		(record.stickerFormats !== undefined && sticker?.$type !== STICKER) ||
		(inline?.$type !== INLINE && inline?.$type !== LEGACY_INLINE)
	)
		return;
	const medium =
		readBluemojiBlob(sticker?.png_512, ['image/png'], BLUEMOJI_FORMATS.sticker.bytes) ??
		readBluemojiBlob(sticker?.webp_512, ['image/webp'], BLUEMOJI_FORMATS.sticker.bytes);
	if (sticker && !medium) return;
	const limit = inline.$type === LEGACY_INLINE ? 262_144 : BLUEMOJI_FORMATS.inline.bytes;
	const small =
		readBluemojiBlob(inline.png_128, ['image/png'], limit) ??
		readBluemojiBlob(inline.webp_128, ['image/webp'], limit);
	if (!medium && !small) return;
	const original = readBluemojiBlob(
		inline.original,
		['image/png', 'image/webp'],
		BLUEMOJI_FORMATS.original.bytes
	);
	return { inline: small, sticker: medium, original };
}

/**
 * Reads a `blue.moji.collection.item` record. Adult-only and self-labelled items return
 * `undefined` unless `sensitive` is set; the app then applies its own policy to `adultOnly`
 * and `labels`. Malformed labels are never returned.
 */
export function readBluemojiItem(
	uri: string,
	cid: string,
	input: unknown,
	{ sensitive = false }: { sensitive?: boolean } = {}
): BluemojiItem | undefined {
	const who = parseBluemojiItemUri(uri);
	const record = object(input);
	if (!who || !isCid(cid) || record?.$type !== BLUEMOJI_ITEM) return;
	const adultOnly = record.adultOnly === true || record.isAdult === true;
	const values = record.labels === undefined ? [] : object(record.labels)?.values;
	if (!Array.isArray(values)) return;
	const labels: string[] = [];
	for (const label of values) {
		const val = object(label)?.val;
		if (typeof val !== 'string') return;
		labels.push(val);
	}
	if (!sensitive && (adultOnly || labels.length)) return;
	const renditions = readBluemojiRenditions(record);
	if (!renditions) return;
	const copyOf = typeof record.copyOf === 'string' ? record.copyOf : undefined;
	if (record.copyOf !== undefined && (!copyOf || !parseBluemojiItemUri(copyOf))) return;
	return {
		...who,
		uri,
		cid,
		copyOf,
		material: readStickerMaterial(record.material),
		adultOnly,
		labels,
		name:
			bluemojiName(typeof record.name === 'string' ? record.name.slice(0, 160) : who.rkey) ||
			who.rkey,
		alt: typeof record.alt === 'string' ? record.alt.trim().slice(0, 500) : '',
		renditions
	};
}

const order: Record<BluemojiSize, readonly BluemojiSize[]> = {
	inline: ['inline', 'sticker'],
	sticker: ['sticker', 'inline'],
	original: ['original', 'sticker', 'inline']
};

/** The preferred rendition, or the nearest available one. Inline never falls back to the original. */
export function selectBluemojiRendition(
	renditions: BluemojiRenditions,
	prefer: BluemojiSize = 'sticker'
): { size: BluemojiSize; blob: BluemojiBlob } | undefined {
	for (const size of order[prefer]) {
		const blob = renditions[size];
		if (blob) return { size, blob };
	}
}

const reference = (blob?: BluemojiBlob): StickerRendition | undefined =>
	blob && { cid: blob.ref.$link, mimeType: blob.mimeType };

/** The record and blob references a `StickerPicker` selection carries. */
export function stickerSelection(item: BluemojiItem): StickerSelection | undefined {
	const sticker = reference(item.renditions.sticker);
	const inline = reference(item.renditions.inline);
	const rendition = sticker ?? inline;
	if (!rendition) return;
	const { uri, cid, name, alt } = item;
	return { uri, cid, name, alt, sticker, inline, rendition };
}

/** A `StickerPicker` option for an item and its app-resolved preview URL. */
export function stickerOption(item: BluemojiItem, previewUrl: string): StickerOption | undefined {
	const selection = stickerSelection(item);
	if (!selection || !previewUrl) return;
	const { uri, cid, name, alt, sticker, inline } = selection;
	return { uri, cid, name, alt, sticker, inline, previewUrl };
}

/**
 * A Bluesky CDN address for an image blob in `did`'s repository, as WebP. `full` is up to
 * 2000px and `thumbnail` up to 1000px. The CDN sends no CORS headers: show the image or draw it
 * on a canvas, but read pixels and export from your own verified copy. It serves whatever the
 * PDS holds for that CID and flattens animation, so keep your verified URL as the fallback.
 */
export function stickerCdnUrl(did: string, cid: string, size: 'thumbnail' | 'full' = 'full') {
	return `https://cdn.bsky.app/img/feed_${size === 'full' ? 'fullsize' : 'thumbnail'}/plain/${did}/${cid}@webp`;
}

/**
 * Whether the leading bytes (at least 21) are an animated WebP. Bluemoji does not flag
 * animation separately, and image CDNs usually flatten it.
 */
export function isAnimatedWebp(bytes: Uint8Array) {
	const text = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
	return (
		bytes.length >= 21 &&
		text(0) === 'RIFF' &&
		text(8) === 'WEBP' &&
		text(12) === 'VP8X' &&
		!!(bytes[20] & 2)
	);
}
