import { stickerMaterialRecipes, stickerMaterials, type StickerMaterial } from './data.js';

export const BOOKSKY_DESIGN = 'app.booksky.sticker.design';
const DEFS = 'app.booksky.sticker.defs#';

/**
 * The newest Booksky renderer whose designs are drawn here: 1, and 2 for a custom `edgeWidth`.
 * Renderer 3 is undocumented and lays its preview out at another scale than its clean image,
 * so those designs keep their preview.
 */
export const BOOKSKY_RENDERER = 2;

/** Booksky's own white edge, as a fraction of the sticker's width. */
export const BOOKSKY_EDGE = 0.066;

// Built-in pictures whose clean image sits exactly where the preview draws it. `bookClub` is
// drawn smaller in its preview, and `portrait` comes from whoever holds the sticker.
const builtins = [
	'star',
	'smileyStar',
	'heart',
	'worm',
	'carrot',
	'apple',
	'sprout',
	'pckt',
	'lottie',
	'bookskyMentioned'
];

export type BookskyBase = 'print' | 'foil' | 'holo' | 'washi';
export type BookskyGlitter = 'prism' | 'sequins' | 'hex';

/**
 * How a `app.booksky.sticker.design` is finished, read from its record. Plain data: safe to
 * send from a server load to the page.
 */
export type BookskyLook = {
	art: 'image' | 'builtin' | 'emoji';
	renderer: number;
	/** Set when the record is exactly one of the twelve Atmo presets. It then renders as that. */
	material?: StickerMaterial;
	/** What it is printed on. Foil takes the picture's own colour. */
	base: BookskyBase;
	/** The laminate, 0 (none) to 1 (a vinyl sticker's full gloss). */
	gloss: number;
	glitter?: BookskyGlitter;
	/** How much the glitter covers, 0 to 1. */
	density: number;
	/** Glitter in the picture's own colour instead of clear. */
	tinted: boolean;
	edge: 'white' | 'none';
	/** White edge width as a fraction of the sticker's width. */
	edgeWidth: number;
	/** A dot cut's dot is part of the clean image. */
	cut: 'shape' | 'dot';
};

/** Either a look that can be drawn, or why the design keeps its finished preview. */
export type BookskyReading =
	{ look: BookskyLook; reason?: undefined } | { look?: undefined; reason: string };

const stacks: Record<string, Pick<BookskyLook, 'base' | 'gloss' | 'glitter' | 'tinted'>> = {
	vinyl: { base: 'print', gloss: 1, tinted: false },
	foil: { base: 'foil', gloss: 0, tinted: false },
	holo: { base: 'holo', gloss: 1, tinted: false },
	glitter: { base: 'print', gloss: 1, glitter: 'prism', tinted: false },
	coloredGlitter: { base: 'print', gloss: 1, glitter: 'prism', tinted: true },
	dotGlitter: { base: 'print', gloss: 0, glitter: 'sequins', tinted: false },
	washi: { base: 'washi', gloss: 0, tinted: false }
};

function object(input: unknown): Record<string, unknown> | undefined {
	return input !== null && typeof input === 'object' && !Array.isArray(input)
		? (input as Record<string, unknown>)
		: undefined;
}
function same(a: unknown, b: unknown): boolean {
	const x = object(a),
		y = object(b);
	return (
		a === b ||
		(!!x &&
			!!y &&
			Object.keys(x).length === Object.keys(y).length &&
			Object.keys(x).every((k) => Object.hasOwn(y, k) && same(x[k], y[k])))
	);
}
const percent = (v: unknown, absent: number) =>
	v === undefined
		? absent
		: typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100
			? v / 100
			: undefined;

/**
 * The design fields Atmo Stickers writes for a material. Matte is a vinyl print without gloss.
 * Foil `color` is the metal's tint, where Booksky's own foil takes the picture's colour.
 */
export function stickerDesignRecipe(material: StickerMaterial): {
	finish: string;
	color?: string;
	flake?: string;
	layers?: Record<string, unknown>;
} {
	return (
		stickerMaterialRecipes[material] ?? { finish: 'vinyl', layers: { base: 'print', gloss: 0 } }
	);
}

// Atmo publishes the cutout itself as flush image art, with one of its recipes at the top level.
function preset(v: Record<string, unknown>, art: Record<string, unknown>) {
	if (
		art.$type !== `${DEFS}imageArt` ||
		!same(art.image, v.image) ||
		v.renderer !== 1 ||
		v.edge !== 'none' ||
		v.cut === 'dot' ||
		v.outline ||
		v.edgeWidth
	)
		return;
	return stickerMaterials.find((name) => {
		const recipe = stickerDesignRecipe(name);
		return (
			recipe.finish === v.finish &&
			recipe.color === v.color &&
			recipe.flake === v.flake &&
			same(v.layers, recipe.layers)
		);
	});
}

/**
 * Reads how a Booksky design record is finished. It does not validate the rest of the record
 * (blobs, edition, labels): that stays with the app. Anything it cannot draw faithfully comes
 * back as a `reason`, and the app shows the design's `preview` instead.
 *
 * Colour, outline, rounded points and the dot of a dot cut are already part of a design's clean
 * `image`, so they are not in the look and are never drawn a second time.
 */
export function readBookskyLook(input: unknown): BookskyReading {
	const v = object(input),
		art = object(v?.art);
	if (!v || !art || (v.$type !== undefined && v.$type !== BOOKSKY_DESIGN))
		return { reason: 'Not a sticker design.' };
	const kind = (
		{
			[`${DEFS}imageArt`]: 'image',
			[`${DEFS}builtinArt`]: 'builtin',
			[`${DEFS}emojiArt`]: 'emoji'
		} as const
	)[String(art.$type)];
	if (!kind) return { reason: 'Unknown kind of art.' };
	// Drawn from whoever holds it, so one clean image cannot stand for it.
	if (kind === 'builtin' && art.art === 'portrait')
		return { reason: 'A portrait is drawn from its holder’s profile picture.' };
	if (kind === 'builtin' && !builtins.includes(art.art as string))
		return { reason: 'The preview of this built-in picture is not drawn from its clean image.' };
	const renderer = v.renderer;
	if (typeof renderer !== 'number' || !Number.isInteger(renderer) || renderer < 1)
		return { reason: 'No renderer version.' };
	if (renderer > BOOKSKY_RENDERER) return { reason: `Needs Booksky renderer ${renderer}.` };
	if (v.cut !== undefined && v.cut !== 'shape' && v.cut !== 'dot')
		return { reason: 'Unknown cut.' };
	// Absent means the default for its art and finish, which only Booksky knows.
	if (v.edge !== 'white' && v.edge !== 'none') return { reason: 'No stated edge.' };
	const width = v.edgeWidth;
	if (
		width !== undefined &&
		(typeof width !== 'number' || !Number.isInteger(width) || width < 1 || width > 150)
	)
		return { reason: 'Unknown edge width.' };
	if (width !== undefined && (v.edge !== 'white' || renderer < 2))
		return { reason: 'An edge width needs a white edge and renderer 2.' };

	let stack = typeof v.finish === 'string' ? stacks[v.finish] : undefined,
		density: number | undefined = 1;
	if (v.layers !== undefined) {
		const layers = object(v.layers);
		if (!layers) return { reason: 'Unknown layers.' };
		const base = layers.base ?? 'print',
			glitter = layers.glitter,
			gloss = percent(layers.gloss, 0);
		density = percent(layers.density, 1);
		if (
			!['print', 'foil', 'holo', 'washi'].includes(base as string) ||
			(glitter !== undefined && !['prism', 'sequins', 'hex'].includes(glitter as string)) ||
			gloss === undefined ||
			density === undefined ||
			(layers.tinted !== undefined && typeof layers.tinted !== 'boolean')
		)
			return { reason: 'Unknown layers.' };
		stack = {
			base: base as BookskyBase,
			gloss,
			glitter: glitter as BookskyGlitter | undefined,
			tinted: layers.tinted === true
		};
	}
	if (!stack) return { reason: 'Unknown finish.' };
	return {
		look: {
			art: kind,
			renderer,
			material: preset(v, art),
			...stack,
			density,
			edge: v.edge,
			edgeWidth: width === undefined ? BOOKSKY_EDGE : width / 1000,
			cut: v.cut === 'dot' ? 'dot' : 'shape'
		}
	};
}
