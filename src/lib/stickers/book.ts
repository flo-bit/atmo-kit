import type { BookskyLook } from './booksky.js';
import type { StickerMaterial } from './data.js';

/** A strong reference to one `app.booksky.sticker.grant` record. */
export type StickerBookRef = { uri: string; cid: string };
/** One sticker stuck on a page, in the wire units of `app.booksky.sticker.defs#placement`. */
export type StickerBookPlacement = {
	grant: StickerBookRef;
	/** Centre, in ten-thousandths of the page's width from its left edge. */
	x: number;
	/** Centre, in ten-thousandths of the page's height from its top edge. */
	y: number;
	/** Stacking order on the page. Higher is on top. */
	z?: number;
	/** Percent of the sticker's own size, 50 to 200. */
	scale?: number;
	/** Tenths of a degree, clockwise, -1800 to 1800. */
	rotation?: number;
	/** Drawn with a corner lifted. */
	peeling?: boolean;
};
export type StickerBookPage = { title?: string; placements: StickerBookPlacement[] };
/** The `pages` and `favorites` of an `app.booksky.sticker.book` record. Other fields pass through. */
export type StickerBookValue = { pages: StickerBookPage[]; favorites?: StickerBookRef[] };
/** One verified copy the account holds, placed or not, with media the host has resolved. */
export type StickerBookItem = {
	grant: StickerBookRef;
	/** A safe public URL: clean artwork with `material`, or the finished preview without one. */
	src: string;
	/** Another safe URL for the same picture, tried once if `src` fails, for example behind a CDN. */
	fallbackSrc?: string;
	alt: string;
	name: string;
	material?: StickerMaterial;
	/** The design's own scale in percent, 100 to 200. Default 100. */
	scale?: number;
	href?: string;
	/**
	 * A Booksky design drawn live on open pages, from `readBookskyLook`. `preview` is its finished
	 * preview and `image` its clean image, each as URLs to try in order (a CDN, then your own).
	 * Left out, or on a page that is not open, the sticker shows `src` as usual.
	 */
	booksky?: { look: BookskyLook; preview: readonly string[]; image: readonly string[] };
};

/** What a book draws for an item: its preview with the live look, or `src` as it is. @internal */
export function stickerBookArt(item: StickerBookItem, plain = false) {
	const urls = (list: unknown) =>
		Array.isArray(list)
			? list.filter((url): url is string => typeof url === 'string' && !!url)
			: [];
	const look = item.booksky?.look,
		image = urls(item.booksky?.image),
		preview = urls(item.booksky?.preview);
	if (!look || !image.length)
		return {
			src: item.src,
			fallbackSrc: item.fallbackSrc,
			material: plain ? undefined : item.material
		};
	return {
		src: preview[0] ?? item.src,
		fallbackSrc: preview[1] ?? item.fallbackSrc,
		material: undefined,
		booksky: plain ? undefined : { look, image }
	};
}

/** Limits of the published lexicon. Edits never exceed them; larger input is shown as it is. */
export const STICKER_BOOK_LIMITS = {
	pages: 50,
	placements: 200,
	favorites: 5,
	titleGraphemes: 64,
	titleBytes: 640,
	position: 10000,
	minScale: 50,
	maxScale: 200,
	rotation: 1800
} as const;
/** Every page is 6 wide by 7 tall. */
export const STICKER_BOOK_PAGE_RATIO = 6 / 7;
/** A sticker at its own size is a square this fraction of the page's width across. */
export const STICKER_BOOK_STICKER_SIZE = 0.23;

const L = STICKER_BOOK_LIMITS;
const int = (value: unknown, fallback: number) =>
	typeof value === 'number' && Number.isFinite(value) ? Math.round(value) + 0 : fallback;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Grants match by URI and CID together, never by URI alone. */
export function sameStickerRef(a?: StickerBookRef, b?: StickerBookRef) {
	return !!a && !!b && a.uri === b.uri && a.cid === b.cid;
}
const key = (ref: StickerBookRef | undefined) =>
	ref && typeof ref.uri === 'string' && typeof ref.cid === 'string' ? `${ref.uri} ${ref.cid}` : '';

/** Width of a placed sticker's square as a fraction of the page's width. */
export function stickerBookSize(placement?: { scale?: number }, item?: { scale?: number }) {
	const design = clamp(int(item?.scale, 100), 100, 200),
		own = clamp(int(placement?.scale, 100), L.minScale, L.maxScale);
	return (STICKER_BOOK_STICKER_SIZE * design * own) / 10000;
}

export type StickerBookSpot = {
	placement: StickerBookPlacement;
	/** Its position in the page's `placements`. */
	index: number;
	item: StickerBookItem;
	/** 0 is the bottom of the stack. */
	rank: number;
};
/** The placements of a page whose grant is among `stickers`, in record order, with stacking. */
export function stickerBookSpots(
	page: StickerBookPage | undefined,
	stickers: readonly StickerBookItem[]
): StickerBookSpot[] {
	const items = new Map<string, StickerBookItem>();
	for (const item of stickers)
		if (key(item?.grant) && !items.has(key(item.grant))) items.set(key(item.grant), item);
	const placements = Array.isArray(page?.placements) ? page.placements : [];
	const spots = placements.flatMap((placement, index) => {
		const item = items.get(key(placement?.grant));
		return item ? [{ placement, index, item, rank: 0 }] : [];
	});
	[...spots]
		.sort((a, b) => int(a.placement.z, 0) - int(b.placement.z, 0) || a.index - b.index)
		.forEach((spot, rank) => (spot.rank = rank));
	return spots;
}

/** Stickers no page holds, in the order given. The pocket is worked out, never stored. */
export function stickerBookPocket(
	book: StickerBookValue | undefined,
	stickers: readonly StickerBookItem[]
): StickerBookItem[] {
	const placed = new Set<string>();
	for (const page of Array.isArray(book?.pages) ? book.pages : [])
		for (const placement of Array.isArray(page?.placements) ? page.placements : [])
			placed.add(key(placement?.grant));
	const seen = new Set<string>();
	return stickers.filter((item) => {
		const id = key(item?.grant);
		if (!id || placed.has(id) || seen.has(id)) return false;
		seen.add(id);
		return true;
	});
}

const pagesOf = (book: StickerBookValue) => (Array.isArray(book.pages) ? book.pages : []);
const placementsOf = (page: StickerBookPage | undefined) =>
	Array.isArray(page?.placements) ? page.placements : [];

function withPage(
	book: StickerBookValue,
	index: number,
	change: (page: StickerBookPage) => StickerBookPage
): StickerBookValue {
	const pages = pagesOf(book);
	if (!pages[index]) return book;
	return { ...book, pages: pages.map((page, i) => (i === index ? change(page) : page)) };
}
function top(page: StickerBookPage | undefined, except = -1) {
	let z: number | undefined;
	placementsOf(page).forEach((placement, i) => {
		if (i !== except) z = Math.max(z ?? -Infinity, int(placement.z, 0));
	});
	return z;
}
const position = (value: number) => clamp(int(value, L.position / 2), 0, L.position);
function rotation(value: number) {
	const turn = int(value, 0) % 3600;
	// Adding 0 turns -0 into 0.
	return (turn > L.rotation ? turn - 3600 : turn < -L.rotation ? turn + 3600 : turn) + 0;
}

/**
 * Moves a placement just far enough that the sticker, however turned and sized, is on its page
 * and not cut off at an edge or in the fold. A sticker too large to fit is centred. A turned
 * sticker is kept in by half of what the corners of its square would need, since artwork
 * rarely fills them: at 45 degrees a corner can reach over the edge by a tenth of the
 * sticker's width. Returns the
 * same book when it already fits. Books are never changed just by being shown: call this for
 * an edit of that sticker.
 */
export function fitPlacement(
	book: StickerBookValue,
	page: number,
	index: number,
	stickers: readonly StickerBookItem[]
): StickerBookValue {
	const placement = placementsOf(pagesOf(book)[page])[index];
	if (!placement) return book;
	const item = stickers.find((sticker) => sameStickerRef(sticker?.grant, placement.grant));
	const turn = (int(placement.rotation, 0) / L.rotation) * Math.PI;
	// Artwork sits inside its square and rarely reaches the corners, so a turned sticker is
	// given half of the extra room its corners would need.
	const reach =
		(stickerBookSize(placement, item) / 2) *
		(0.5 + 0.5 * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn))));
	const fit = (value: number, half: number) =>
		half >= L.position / 2
			? L.position / 2
			: clamp(value, Math.ceil(half), L.position - Math.ceil(half));
	const x = fit(int(placement.x, L.position / 2), reach * L.position),
		y = fit(int(placement.y, L.position / 2), reach * STICKER_BOOK_PAGE_RATIO * L.position);
	if (x === placement.x && y === placement.y) return book;
	return updatePlacement(book, page, index, { x, y });
}

/** Whether another sticker fits on a page. */
export function stickerBookHasRoom(book: StickerBookValue, page: number) {
	const target = pagesOf(book)[page];
	return !!target && placementsOf(target).length < L.placements;
}

/** Sticks a sticker from the pocket on a page, on top. */
export function placeSticker(
	book: StickerBookValue,
	page: number,
	item: StickerBookItem,
	at: { x: number; y: number }
): StickerBookValue {
	if (!stickerBookHasRoom(book, page) || !key(item?.grant)) return book;
	return withPage(book, page, (target) => {
		const z = top(target);
		const placement: StickerBookPlacement = {
			grant: { uri: item.grant.uri, cid: item.grant.cid },
			x: position(at.x),
			y: position(at.y),
			...(z === undefined ? {} : { z: z + 1 })
		};
		return { ...target, placements: [...placementsOf(target), placement] };
	});
}

/** Changes where and how one placement sits. Everything else on it is kept. */
export function updatePlacement(
	book: StickerBookValue,
	page: number,
	index: number,
	patch: { x?: number; y?: number; scale?: number; rotation?: number; peeling?: boolean }
): StickerBookValue {
	if (!placementsOf(pagesOf(book)[page])[index]) return book;
	return withPage(book, page, (target) => ({
		...target,
		placements: placementsOf(target).map((placement, i) => {
			if (i !== index) return placement;
			const next = { ...placement };
			if (patch.x !== undefined) next.x = position(patch.x);
			if (patch.y !== undefined) next.y = position(patch.y);
			if (patch.scale !== undefined)
				next.scale = clamp(int(patch.scale, 100), L.minScale, L.maxScale);
			if (patch.rotation !== undefined) next.rotation = rotation(patch.rotation);
			if (patch.peeling !== undefined) next.peeling = !!patch.peeling;
			return next;
		})
	}));
}

/** Puts a placement on top of or under everything else on its page. */
export function stackPlacement(
	book: StickerBookValue,
	page: number,
	index: number,
	to: 'front' | 'back'
): StickerBookValue {
	const target = pagesOf(book)[page],
		placement = placementsOf(target)[index];
	if (!placement) return book;
	let low: number | undefined;
	placementsOf(target).forEach((other, i) => {
		if (i !== index) low = Math.min(low ?? Infinity, int(other.z, 0));
	});
	const high = top(target, index);
	if (high === undefined || low === undefined) return book;
	const z = to === 'front' ? high + 1 : low - 1;
	// Already there, counting record order between equal values.
	const current = int(placement.z, 0);
	if (to === 'front' ? current > high : current < low) return book;
	return withPage(book, page, (target) => ({
		...target,
		placements: placementsOf(target).map((other, i) => (i === index ? { ...other, z } : other))
	}));
}

/** Moves a placement, to another page if `to` differs, and puts it on top. Returns its new place. */
export function movePlacement(
	book: StickerBookValue,
	page: number,
	index: number,
	to: number,
	at: { x: number; y: number }
): { book: StickerBookValue; page: number; index: number } {
	const pages = pagesOf(book),
		placement = placementsOf(pages[page])[index];
	const same = { book, page, index };
	if (!placement || !pages[to]) return same;
	if (to === page) {
		const high = top(pages[page], index);
		const moved = {
			...placement,
			x: position(at.x),
			y: position(at.y),
			...(high !== undefined && int(placement.z, 0) <= high ? { z: high + 1 } : {})
		};
		if (moved.x === placement.x && moved.y === placement.y && moved.z === placement.z) return same;
		return {
			book: withPage(book, page, (target) => ({
				...target,
				placements: placementsOf(target).map((other, i) => (i === index ? moved : other))
			})),
			page,
			index
		};
	}
	if (!stickerBookHasRoom(book, to)) return same;
	const high = top(pages[to]);
	const moved = { ...placement, x: position(at.x), y: position(at.y) };
	if (high === undefined) delete moved.z;
	else moved.z = high + 1;
	return {
		book: {
			...book,
			pages: pages.map((target, i) =>
				i === page
					? { ...target, placements: placementsOf(target).filter((_, j) => j !== index) }
					: i === to
						? { ...target, placements: [...placementsOf(target), moved] }
						: target
			)
		},
		page: to,
		index: placementsOf(pages[to]).length
	};
}

/** Takes a sticker off its page. It is then in the pocket again. */
export function removePlacement(book: StickerBookValue, page: number, index: number) {
	if (!placementsOf(pagesOf(book)[page])[index]) return book;
	return withPage(book, page, (target) => ({
		...target,
		placements: placementsOf(target).filter((_, i) => i !== index)
	}));
}

/** Adds an empty page at `at`, or at the end. */
export function addPage(book: StickerBookValue, at = pagesOf(book).length): StickerBookValue {
	const pages = pagesOf(book);
	if (pages.length >= L.pages) return book;
	const index = clamp(int(at, pages.length), 0, pages.length);
	return { ...book, pages: [...pages.slice(0, index), { placements: [] }, ...pages.slice(index)] };
}

/** Cuts a title to the lexicon's 64 graphemes and 640 bytes. */
export function stickerBookTitle(text: string) {
	const trimmed = String(text ?? '')
		.replace(/\s+/g, ' ')
		.trim();
	const parts =
		typeof Intl !== 'undefined' && 'Segmenter' in Intl
			? Array.from(new Intl.Segmenter().segment(trimmed), (part) => part.segment)
			: Array.from(trimmed);
	const encoder = new TextEncoder();
	let title = '',
		bytes = 0;
	for (const part of parts.slice(0, L.titleGraphemes)) {
		bytes += encoder.encode(part).length;
		if (bytes > L.titleBytes) break;
		title += part;
	}
	return title.trim();
}

/** Sets a page's title, or removes it when empty. */
export function titlePage(book: StickerBookValue, page: number, text: string): StickerBookValue {
	const target = pagesOf(book)[page];
	if (!target) return book;
	const title = stickerBookTitle(text);
	if ((target.title ?? '') === title) return book;
	return withPage(book, page, (target) => {
		const next = { ...target };
		if (title) next.title = title;
		else delete next.title;
		return next;
	});
}

/** Moves a page to another position. */
export function movePage(book: StickerBookValue, from: number, to: number): StickerBookValue {
	const pages = [...pagesOf(book)];
	if (!pages[from] || !pages[to] || from === to) return book;
	pages.splice(to, 0, ...pages.splice(from, 1));
	return { ...book, pages };
}

/**
 * Where a page's placements that cannot be shown would go if the page were removed: a
 * neighbouring page with room. `undefined` when there are none to keep, `-1` when nothing has room.
 */
function refuge(book: StickerBookValue, index: number, stickers: readonly StickerBookItem[]) {
	const pages = pagesOf(book),
		page = pages[index];
	const shown = new Set(stickerBookSpots(page, stickers).map((spot) => spot.index));
	const kept = placementsOf(page).filter((_, i) => !shown.has(i));
	if (!kept.length) return;
	const to = [index - 1, index + 1].find(
		(i) => pages[i] && placementsOf(pages[i]).length + kept.length <= L.placements
	);
	return { to: to ?? -1, kept };
}

/** Whether a page can be removed without losing a placement the viewer cannot see. */
export function canRemovePage(
	book: StickerBookValue,
	index: number,
	stickers: readonly StickerBookItem[]
) {
	return !!pagesOf(book)[index] && refuge(book, index, stickers)?.to !== -1;
}

/**
 * Removes a page. Its stickers are in the pocket again. Placements whose grant is not among
 * `stickers` are not dropped: they move to a neighbouring page, and if none has room the page stays.
 */
export function removePage(
	book: StickerBookValue,
	index: number,
	stickers: readonly StickerBookItem[]
): StickerBookValue {
	const pages = pagesOf(book);
	if (!pages[index]) return book;
	const rescue = refuge(book, index, stickers);
	if (rescue?.to === -1) return book;
	return {
		...book,
		pages: pages.flatMap((page, i) =>
			i === index
				? []
				: rescue && i === rescue.to
					? [{ ...page, placements: [...placementsOf(page), ...rescue.kept] }]
					: [page]
		)
	};
}

const favoritesOf = (book: StickerBookValue) =>
	Array.isArray(book.favorites) ? book.favorites : [];
export function isFavoriteSticker(book: StickerBookValue, ref: StickerBookRef) {
	return favoritesOf(book).some((favorite) => sameStickerRef(favorite, ref));
}
/**
 * The favorites a profile shows, in order. With none chosen that is the first five stickers,
 * as the lexicon says ("the first five they earned"), so pass `stickers` in the order earned.
 */
export function stickerBookFavorites(
	book: StickerBookValue | undefined,
	stickers: readonly StickerBookItem[] = []
): { refs: StickerBookRef[]; implicit: boolean } {
	const chosen = book ? favoritesOf(book) : [];
	if (chosen.length) return { refs: chosen, implicit: false };
	const refs: StickerBookRef[] = [];
	for (const item of stickers) {
		if (refs.length >= L.favorites) break;
		if (key(item?.grant) && !refs.some((ref) => sameStickerRef(ref, item.grant)))
			refs.push({ uri: item.grant.uri, cid: item.grant.cid });
	}
	return { refs, implicit: refs.length > 0 };
}
/**
 * Adds a grant to the favorites, up to five, or takes it out. With `stickers`, a book that has
 * chosen none starts from the five a profile shows by default, so the first change keeps them.
 */
export function toggleFavorite(
	book: StickerBookValue,
	ref: StickerBookRef,
	stickers?: readonly StickerBookItem[]
): StickerBookValue {
	const favorites = stickers ? stickerBookFavorites(book, stickers).refs : favoritesOf(book);
	if (favorites.some((favorite) => sameStickerRef(favorite, ref)))
		return { ...book, favorites: favorites.filter((favorite) => !sameStickerRef(favorite, ref)) };
	if (favorites.length >= L.favorites || !key(ref)) return book;
	return { ...book, favorites: [...favorites, { uri: ref.uri, cid: ref.cid }] };
}
/** Moves a favorite to another position. Profiles show them in this order. */
export function moveFavorite(book: StickerBookValue, from: number, to: number): StickerBookValue {
	const favorites = [...favoritesOf(book)];
	if (!favorites[from] || !favorites[to] || from === to) return book;
	favorites.splice(to, 0, ...favorites.splice(from, 1));
	return { ...book, favorites };
}
/** Takes the favorite at a position out, whether or not its sticker can be shown. */
export function removeFavorite(book: StickerBookValue, index: number): StickerBookValue {
	const favorites = favoritesOf(book);
	if (!favorites[index]) return book;
	return { ...book, favorites: favorites.filter((_, i) => i !== index) };
}

/** Whether two values hold the same pages and favorites, whatever else differs. */
export function sameStickerBook(a?: StickerBookValue, b?: StickerBookValue) {
	if (a === b) return true;
	if (!a || !b) return false;
	if (a.pages === b.pages && a.favorites === b.favorites) return true;
	return (
		JSON.stringify([a.pages, a.favorites ?? null]) ===
		JSON.stringify([b.pages, b.favorites ?? null])
	);
}
