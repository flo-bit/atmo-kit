import { expect, test } from 'vitest';
import {
	STICKER_BOOK_LIMITS,
	addPage,
	canRemovePage,
	fitPlacement,
	isFavoriteSticker,
	moveFavorite,
	movePage,
	movePlacement,
	placeSticker,
	removeFavorite,
	removePage,
	removePlacement,
	sameStickerBook,
	sameStickerRef,
	stackPlacement,
	stickerBookFavorites,
	stickerBookPocket,
	stickerBookSize,
	stickerBookSpots,
	stickerBookTitle,
	titlePage,
	toggleFavorite,
	updatePlacement,
	type StickerBookItem,
	type StickerBookValue
} from '../lib/stickers-data.js';

const ref = (name: string, cid = `cid-${name}`) => ({
	uri: `at://did:plc:abcdefghijklmnopqrstuvwx/app.booksky.sticker.grant/${name}`,
	cid
});
const item = (name: string, more: Partial<StickerBookItem> = {}): StickerBookItem => ({
	grant: ref(name),
	src: `/${name}.png`,
	alt: name,
	name,
	...more
});
const stickers = [item('a'), item('b'), item('c', { scale: 150 }), item('d')];
// Deep frozen, so any mutation of the input throws.
function freeze<T>(value: T): T {
	if (value && typeof value === 'object') {
		Object.values(value).forEach(freeze);
		Object.freeze(value);
	}
	return value;
}
const book = () =>
	freeze({
		$type: 'app.booksky.sticker.book',
		updatedAt: '2026-12-01T00:00:00.000Z',
		future: { kept: true },
		pages: [
			{
				title: 'One',
				ribbon: 'red',
				placements: [
					{ grant: ref('a'), x: 2000, y: 3000, sheen: 4 },
					{ grant: ref('gone'), x: 5000, y: 5000, rotation: 120, note: 'unresolved' },
					{ grant: ref('b'), x: 6000, y: 7000, z: 4, scale: 120, rotation: -300, peeling: true }
				]
			},
			{ placements: [] }
		],
		favorites: [ref('a'), ref('gone')]
	}) as StickerBookValue & Record<string, unknown>;

test('sizes stickers as 23% of the page width times design and placement scale', () => {
	expect(stickerBookSize()).toBeCloseTo(0.23);
	expect(stickerBookSize({ scale: 200 }, { scale: 150 })).toBeCloseTo(0.69);
	expect(stickerBookSize({ scale: 50 })).toBeCloseTo(0.115);
	// Out of range values are shown clamped, never trusted.
	expect(stickerBookSize({ scale: 9000 }, { scale: 5 })).toBeCloseTo(0.46);
	expect(stickerBookSize({ scale: Number.NaN })).toBeCloseTo(0.23);
});

test('matches grants by URI and CID together', () => {
	expect(sameStickerRef(ref('a'), ref('a'))).toBe(true);
	expect(sameStickerRef(ref('a'), ref('a', 'other'))).toBe(false);
	expect(sameStickerRef(ref('a'), undefined)).toBe(false);
	// A placement of an older version of the grant is not drawn, and its sticker is loose.
	const stale: StickerBookValue = {
		pages: [{ placements: [{ grant: ref('a', 'old'), x: 1, y: 1 }] }]
	};
	expect(stickerBookSpots(stale.pages[0], stickers)).toEqual([]);
	expect(stickerBookPocket(stale, stickers).map((s) => s.name)).toEqual(['a', 'b', 'c', 'd']);
});

test('draws only resolved placements, stacked by z then record order', () => {
	const spots = stickerBookSpots(book().pages[0], stickers);
	expect(spots.map((s) => [s.item.name, s.index, s.rank])).toEqual([
		['a', 0, 0],
		['b', 2, 1]
	]);
	const tied: StickerBookValue['pages'][number] = {
		placements: [
			{ grant: ref('a'), x: 0, y: 0, z: 2 },
			{ grant: ref('b'), x: 0, y: 0, z: -1 },
			{ grant: ref('c'), x: 0, y: 0, z: 2 },
			{ grant: ref('d'), x: 0, y: 0 }
		]
	};
	expect(stickerBookSpots(tied, stickers).map((s) => s.rank)).toEqual([2, 0, 3, 1]);
	expect(stickerBookSpots(undefined, stickers)).toEqual([]);
	expect(stickerBookSpots({ placements: null as never }, stickers)).toEqual([]);
});

test('works the pocket out from every page, without duplicates', () => {
	expect(stickerBookPocket(book(), [...stickers, item('a')]).map((s) => s.name)).toEqual([
		'c',
		'd'
	]);
	expect(stickerBookPocket(undefined, stickers)).toHaveLength(4);
	expect(stickerBookPocket({ pages: [] }, [])).toEqual([]);
});

test('places from the pocket on top, in integers inside the page, keeping everything else', () => {
	const before = book();
	const after = placeSticker(before, 0, stickers[2], { x: 12345.6, y: -40 });
	expect(after.pages[0].placements[3]).toEqual({ grant: ref('c'), x: 10000, y: 0, z: 5 });
	expect(after.pages[0].placements.slice(0, 3)).toEqual(before.pages[0].placements);
	expect(after).toMatchObject({
		$type: before.$type,
		updatedAt: before.updatedAt,
		future: { kept: true }
	});
	expect((after.pages[0] as Record<string, unknown>).ribbon).toBe('red');
	expect(after.pages[1]).toBe(before.pages[1]);
	// No z is invented on a page that has none.
	expect(placeSticker(before, 1, stickers[3], { x: 5000, y: 5000 }).pages[1].placements).toEqual([
		{ grant: ref('d'), x: 5000, y: 5000 }
	]);
	expect(placeSticker(before, 9, stickers[3], { x: 1, y: 1 })).toBe(before);
});

test('respects the placement limit per page', () => {
	const full: StickerBookValue = {
		pages: [
			{
				placements: Array.from({ length: STICKER_BOOK_LIMITS.placements }, () => ({
					grant: ref('gone'),
					x: 1,
					y: 1
				}))
			},
			{ placements: [{ grant: ref('a'), x: 1, y: 1 }] }
		]
	};
	expect(placeSticker(full, 0, stickers[1], { x: 1, y: 1 })).toBe(full);
	const moved = movePlacement(full, 1, 0, 0, { x: 5, y: 5 });
	expect(moved).toEqual({ book: full, page: 1, index: 0 });
});

test('updates one placement within the schema ranges and keeps unknown fields', () => {
	const before = book();
	const after = updatePlacement(before, 0, 2, { x: 99999, scale: 500, rotation: 1900 });
	expect(after.pages[0].placements[2]).toEqual({
		grant: ref('b'),
		x: 10000,
		y: 7000,
		z: 4,
		scale: 200,
		rotation: -1700,
		peeling: true
	});
	expect(
		updatePlacement(before, 0, 0, { scale: 10.4, rotation: -3599.6 }).pages[0].placements[0]
	).toEqual({ grant: ref('a'), x: 2000, y: 3000, sheen: 4, scale: 50, rotation: 0 });
	expect(updatePlacement(before, 0, 0, { rotation: 1800 }).pages[0].placements[0].rotation).toBe(
		1800
	);
	expect(updatePlacement(before, 0, 0, { peeling: true }).pages[0].placements[0].peeling).toBe(
		true
	);
	expect(after.pages[0].placements[1]).toBe(before.pages[0].placements[1]);
	expect(updatePlacement(before, 0, 7, { x: 1 })).toBe(before);
});

test('restacks against every placement on the page, drawn or not', () => {
	const before = book();
	const back = stackPlacement(before, 0, 2, 'back');
	expect(back.pages[0].placements[2].z).toBe(-1);
	expect(stackPlacement(before, 0, 0, 'front').pages[0].placements[0].z).toBe(5);
	// Already on top: nothing to commit.
	expect(stackPlacement(before, 0, 2, 'front')).toBe(before);
	const alone: StickerBookValue = { pages: [{ placements: [{ grant: ref('a'), x: 1, y: 1 }] }] };
	expect(stackPlacement(alone, 0, 0, 'front')).toBe(alone);
});

test('moves within a page onto the top, and across pages with its look intact', () => {
	const before = book();
	const within = movePlacement(before, 0, 0, 0, { x: 2500, y: 3500 });
	expect(within).toMatchObject({ page: 0, index: 0 });
	expect(within.book.pages[0].placements[0]).toEqual({
		grant: ref('a'),
		x: 2500,
		y: 3500,
		sheen: 4,
		z: 5
	});
	expect(movePlacement(before, 0, 2, 0, { x: 6000, y: 7000 }).book).toBe(before);
	const across = movePlacement(before, 0, 2, 1, { x: 100, y: 200 });
	expect(across).toMatchObject({ page: 1, index: 0 });
	expect(across.book.pages[0].placements).toHaveLength(2);
	expect(across.book.pages[1].placements).toEqual([
		{ grant: ref('b'), x: 100, y: 200, scale: 120, rotation: -300, peeling: true }
	]);
	expect(movePlacement(before, 0, 0, 5, { x: 1, y: 1 }).book).toBe(before);
});

test('returns a sticker to the pocket by removing only its placement', () => {
	const before = book();
	const after = removePlacement(before, 0, 0);
	expect(after.pages[0].placements).toEqual(before.pages[0].placements.slice(1));
	expect(stickerBookPocket(after, stickers).map((s) => s.name)).toEqual(['a', 'c', 'd']);
	// Still a favorite: favorites are about grants, not placements.
	expect(isFavoriteSticker(after, ref('a'))).toBe(true);
	expect(removePlacement(before, 0, 9)).toBe(before);
});

test('adds, titles and reorders pages within the limits', () => {
	const before = book();
	expect(addPage(before).pages).toHaveLength(3);
	expect(addPage(before, 1).pages[1]).toEqual({ placements: [] });
	expect(addPage(before, 1).pages[2]).toBe(before.pages[1]);
	const most: StickerBookValue = {
		pages: Array.from({ length: STICKER_BOOK_LIMITS.pages }, () => ({ placements: [] }))
	};
	expect(addPage(most)).toBe(most);

	expect(titlePage(before, 1, '  Pond   life ').pages[1]).toEqual({
		title: 'Pond life',
		placements: []
	});
	expect(titlePage(before, 0, 'One')).toBe(before);
	const untitled = titlePage(before, 0, '   ');
	expect('title' in untitled.pages[0]).toBe(false);
	expect((untitled.pages[0] as Record<string, unknown>).ribbon).toBe('red');
	expect([...new Intl.Segmenter().segment(stickerBookTitle('👩‍👩‍👧‍👦'.repeat(80)))]).toHaveLength(25);
	expect(stickerBookTitle('a'.repeat(100))).toHaveLength(64);
	expect(new TextEncoder().encode(stickerBookTitle('👩‍👩‍👧‍👦'.repeat(80))).length).toBeLessThanOrEqual(
		640
	);

	expect(movePage(before, 0, 1).pages).toEqual([before.pages[1], before.pages[0]]);
	expect(movePage(before, 0, 0)).toBe(before);
	expect(movePage(before, 0, 4)).toBe(before);
});

test('removing a page pockets its stickers but never drops an unresolved placement', () => {
	const before = book();
	expect(canRemovePage(before, 0, stickers)).toBe(true);
	const after = removePage(before, 0, stickers);
	expect(after.pages).toHaveLength(1);
	expect(after.pages[0].placements).toEqual([before.pages[0].placements[1]]);
	expect(stickerBookPocket(after, stickers)).toHaveLength(4);
	expect(removePage(before, 1, stickers).pages).toEqual([before.pages[0]]);

	// The only page: nowhere to keep the unresolved placement, so the page stays.
	const only = freeze({ pages: [before.pages[0]] });
	expect(canRemovePage(only, 0, stickers)).toBe(false);
	expect(removePage(only, 0, stickers)).toBe(only);
	// With every grant resolved the last page can go.
	expect(removePage(only, 0, [...stickers, item('gone')]).pages).toEqual([]);
	// Neighbours without room cannot take it either.
	const crowded: StickerBookValue = {
		pages: [
			before.pages[0],
			{
				placements: Array.from({ length: STICKER_BOOK_LIMITS.placements }, () => ({
					grant: ref('gone'),
					x: 1,
					y: 1
				}))
			}
		]
	};
	expect(canRemovePage(crowded, 0, stickers)).toBe(false);
	expect(removePage(crowded, 0, stickers)).toBe(crowded);
	expect(canRemovePage(before, 5, stickers)).toBe(false);
});

test('keeps up to five favorites in order, including ones it cannot show', () => {
	const before = book();
	const added = toggleFavorite(before, ref('b'));
	expect(added.favorites).toEqual([ref('a'), ref('gone'), ref('b')]);
	expect(toggleFavorite(added, ref('a')).favorites).toEqual([ref('gone'), ref('b')]);
	const full = ['c', 'd'].reduce((value, name) => toggleFavorite(value, ref(name)), added);
	expect(full.favorites).toHaveLength(5);
	expect(toggleFavorite(full, ref('e'))).toBe(full);
	expect(toggleFavorite(full, ref('d')).favorites).toHaveLength(4);
	expect(moveFavorite(before, 0, 1).favorites).toEqual([ref('gone'), ref('a')]);
	expect(moveFavorite(before, 0, 3)).toBe(before);
	expect(removeFavorite(before, 1).favorites).toEqual([ref('a')]);
	// A version of the grant with another CID is a different favorite.
	expect(isFavoriteSticker(before, ref('a', 'other'))).toBe(false);
	expect(toggleFavorite({ pages: [] }, ref('a'))).toEqual({ pages: [], favorites: [ref('a')] });
});

test('compares books by pages and favorites only', () => {
	const before = book();
	expect(sameStickerBook(before, { ...before, updatedAt: 'later' } as never)).toBe(true);
	expect(sameStickerBook(before, JSON.parse(JSON.stringify(before)))).toBe(true);
	expect(sameStickerBook(before, removePlacement(before, 0, 0))).toBe(false);
	expect(sameStickerBook(before, undefined)).toBe(false);
});

test('tolerates malformed input without throwing', () => {
	const broken = { pages: [null, { placements: [null, { grant: null, x: 'a' }] }] } as never;
	expect(stickerBookPocket(broken, stickers)).toHaveLength(4);
	expect(stickerBookSpots((broken as StickerBookValue).pages[1], stickers)).toEqual([]);
	expect(addPage({} as never).pages).toEqual([{ placements: [] }]);
	expect(removePage({} as never, 0, stickers)).toEqual({});
});

test('fits a placement onto its page only as far as needed, for any turn and size', () => {
	const at = (x: number, y: number, more = {}) =>
		freeze({
			pages: [{ placements: [{ grant: ref('a'), x, y, keep: 1, ...more }] }]
		}) as StickerBookValue;
	const fitted = (value: StickerBookValue, list = stickers) =>
		fitPlacement(value, 0, 0, list).pages[0].placements[0];
	// Already whole on the page: the very same book comes back.
	const fine = at(5000, 5000);
	expect(fitPlacement(fine, 0, 0, stickers)).toBe(fine);
	const edge = at(1150, 986);
	expect(fitPlacement(edge, 0, 0, stickers)).toBe(edge);
	// Half of 23 percent of the width, and the same length as a share of the 7/6 height.
	expect(fitted(at(0, 0))).toEqual({ grant: ref('a'), x: 1150, y: 986, keep: 1 });
	expect(fitted(at(10000, 10000))).toMatchObject({ x: 8850, y: 9014 });
	expect(fitted(at(9000, 5000))).toMatchObject({ x: 8850, y: 5000 });
	// Larger and turned stickers need more room; a quarter turn needs no more than none.
	expect(fitted(at(0, 5000, { scale: 200 })).x).toBe(2300);
	expect(fitted(at(0, 5000, { scale: 200, rotation: 900 })).x).toBe(2300);
	expect(fitted(at(0, 5000, { scale: 200, rotation: 450 })).x).toBeGreaterThan(2700);
	expect(fitted(at(0, 5000, { scale: 200, rotation: -1350 })).x).toBe(
		fitted(at(0, 5000, { scale: 200, rotation: 450 })).x
	);
	// The design's own scale counts, and one too large for the page is centred.
	expect(fitted(at(0, 5000), [item('a', { scale: 200 })]).x).toBe(2300);
	// 92 percent of the width, turned: wider than the page, so centred across. It still fits
	// down the taller page, just.
	const huge = fitted(at(0, 0, { scale: 200, rotation: 450 }), [item('a', { scale: 200 })]);
	expect(huge.x).toBe(5000);
	expect(huge.y).toBeGreaterThan(4500);
	expect(huge.y).toBeLessThanOrEqual(5000);
	// Unknown grants are sized as a plain sticker, and a missing placement changes nothing.
	expect(fitted(at(0, 5000), []).x).toBe(1150);
	expect(fitPlacement(fine, 0, 4, stickers)).toBe(fine);
	expect(fitPlacement(fine, 3, 0, stickers)).toBe(fine);
});

test('shows the first five stickers as favorites until some are chosen', () => {
	const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => item(name));
	expect(stickerBookFavorites({ pages: [] }, many)).toEqual({
		refs: ['a', 'b', 'c', 'd', 'e'].map((name) => ref(name)),
		implicit: true
	});
	expect(stickerBookFavorites({ pages: [], favorites: [] }, many).implicit).toBe(true);
	expect(stickerBookFavorites({ pages: [] }, [])).toEqual({ refs: [], implicit: false });
	// Chosen favorites are used as they are, shown or not.
	const chosen = { pages: [], favorites: [ref('f'), ref('gone')] };
	expect(stickerBookFavorites(chosen, many)).toEqual({ refs: chosen.favorites, implicit: false });
	// The first change starts from what a profile was showing.
	expect(toggleFavorite({ pages: [] }, ref('b'), many).favorites).toEqual(
		['a', 'c', 'd', 'e'].map((name) => ref(name))
	);
	const full = { pages: [] };
	expect(toggleFavorite(full, ref('f'), many)).toBe(full);
	// Without the stickers nothing is assumed.
	expect(toggleFavorite({ pages: [] }, ref('b')).favorites).toEqual([ref('b')]);
});
