import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import {
	StickerBook,
	StickerPage,
	StickerPocket,
	projectTilt,
	readBookskyLook,
	requestStickerOrientation,
	stickerOrientationAvailable,
	unprojectTilt
} from '../lib/stickers.js';
import type { StickerBookItem, StickerBookValue } from '../lib/stickers.js';
import '../routes/layout.css';

const art = (color: string) => {
	const c = document.createElement('canvas');
	c.width = c.height = 48;
	const ctx = c.getContext('2d')!;
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.arc(24, 24, 20, 0, 7);
	ctx.fill();
	return c.toDataURL();
};
const ref = (name: string, cid = `cid-${name}`) => ({
	uri: `at://did:plc:abcdefghijklmnopqrstuvwx/app.booksky.sticker.grant/${name}`,
	cid
});
const item = (name: string, color: string, more: Partial<StickerBookItem> = {}) => ({
	grant: ref(name),
	src: art(color),
	alt: `${name} art`,
	name,
	...more
});
const stickers: StickerBookItem[] = [
	item('Sun', '#f5b301', { material: 'Gold' }),
	item('Sea', '#1c7ed6'),
	item('Leaf', '#2f9e44', { scale: 150 }),
	item('Plum', '#862e9c')
];
function freeze<T>(value: T): T {
	if (value && typeof value === 'object') {
		Object.values(value).forEach(freeze);
		Object.freeze(value);
	}
	return value;
}
const value = () =>
	freeze({
		$type: 'app.booksky.sticker.book',
		updatedAt: '2026-12-01T00:00:00.000Z',
		pages: [
			{
				title: 'First',
				placements: [
					{ grant: ref('Sun'), x: 3000, y: 3000, sheen: 1 },
					{ grant: ref('Lost'), x: 5000, y: 5000, note: 'unresolved' },
					{ grant: ref('Sea'), x: 7000, y: 6000, z: 3, scale: 120, rotation: 150 }
				]
			},
			{ placements: [] },
			{ title: 'Third', placements: [] }
		],
		favorites: [ref('Sun'), ref('Lost')]
	}) as StickerBookValue;

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const book = () => document.querySelector<HTMLElement>('[data-slot="sticker-book"]')!;
const open = () =>
	[...document.querySelectorAll<HTMLElement>('.leaf.left, .leaf.right, .leaf.only')].map((leaf) =>
		Number(leaf.dataset.bookPage)
	);
const spot = (pageIndex: number, index: number) =>
	document.querySelector<HTMLElement>(
		`[data-book-page="${pageIndex}"] [data-sticker-spot="${index}"]`
	)!;
function fire(
	target: EventTarget,
	type: string,
	x: number,
	y: number,
	more: PointerEventInit = {}
) {
	target.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			clientX: x,
			clientY: y,
			pointerId: 1,
			isPrimary: true,
			pointerType: 'mouse',
			...more
		})
	);
}
async function drag(from: Element, to: { x: number; y: number }, more: PointerEventInit = {}) {
	const box = from.getBoundingClientRect(),
		x = box.left + box.width / 2,
		y = box.top + box.height / 2;
	fire(from, 'pointerdown', x, y, more);
	for (const t of [0.3, 0.7, 1]) {
		fire(window, 'pointermove', x + (to.x - x) * t, y + (to.y - y) * t, more);
		await frame();
	}
	fire(window, 'pointerup', to.x, to.y, more);
	await frame();
}
const center = (element: Element, fx = 0.5, fy = 0.5) => {
	const box = element.getBoundingClientRect();
	return { x: box.left + box.width * fx, y: box.top + box.height * fy };
};
const sheet = (index: number) =>
	document.querySelector(`[data-book-page="${index}"] [data-slot="sticker-page"]`)!;
const key = (target: Element, name: string, more: KeyboardEventInit = {}) =>
	target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...more }));
function narrow(width: number) {
	const host = document.createElement('div');
	host.style.width = `${width}px`;
	document.body.append(host);
	return host;
}
function reduceMotion() {
	const real = window.matchMedia.bind(window);
	vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
		query.includes('reduced-motion')
			? ({
					...real(query),
					matches: true,
					addEventListener() {},
					removeEventListener() {}
				} as never)
			: real(query)
	);
}

afterEach(() => {
	vi.restoreAllMocks();
	document.querySelectorAll('body > div[style*="width"]').forEach((node) => node.remove());
});

it('shows a read-only book: only resolved stickers, no editing, inspect on click', async () => {
	const oninspect = vi.fn(),
		onchange = vi.fn();
	await render(StickerBook, { book: value(), stickers, oninspect, onchange });
	await expect
		.element(page.getByRole('button', { name: 'Sun. Sun art', exact: true }))
		.toBeInTheDocument();
	expect(spot(0, 0).style.cssText).toContain('left: 30%');
	expect(spot(0, 0).style.cssText).toContain('width: 23%');
	// Sea is on top, larger and turned. The unresolved placement is not drawn.
	expect(spot(0, 2).style.cssText).toContain('width: 27.6%');
	expect(spot(0, 2).style.getPropertyValue('--turn')).toBe('15deg');
	expect(Number(spot(0, 2).style.zIndex)).toBeGreaterThan(Number(spot(0, 0).style.zIndex));
	expect(document.querySelector('[data-book-page="0"] [data-sticker-spot="1"]')).toBeNull();
	// The pocket holds what no page does.
	const pocket = page.getByRole('region', { name: 'Pocket' });
	await expect.element(pocket.getByRole('button', { name: 'Leaf. Leaf art' })).toBeInTheDocument();
	expect(document.querySelectorAll('[data-sticker-pocket-item]')).toHaveLength(2);

	expect(document.querySelector('input')).toBeNull();
	expect(document.querySelector('[aria-label="Favorites, 2 of 5"]')).toBeNull();
	expect(page.getByRole('button', { name: /options/ }).elements()).toHaveLength(0);
	await drag(spot(0, 0), center(sheet(0), 0.5, 0.9));
	key(spot(0, 0), 'ArrowRight', { shiftKey: true });
	key(spot(0, 0), 'Delete');
	spot(0, 0).click();
	await pocket.getByRole('button', { name: 'Leaf. Leaf art' }).click();
	expect(oninspect.mock.calls.map(([sticker]) => sticker.name)).toEqual(['Sun', 'Leaf']);
	expect(onchange).not.toHaveBeenCalled();
	expect(document.querySelector('[data-sticker-frame]')).toBeNull();
});

it('turns pages by button, key, drag, edge tap and wheel, one at a time, and never stays inert', async () => {
	const host = narrow(380);
	await render(StickerBook, { book: value(), stickers }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0]);
	expect(book().hasAttribute('data-spread')).toBe(false);
	const settled = async (index: number) => {
		await expect.poll(open, { timeout: 3000 }).toEqual([index]);
		await expect
			.poll(() => document.querySelector('.stage')!.hasAttribute('data-turning'), { timeout: 3000 })
			.toBe(false);
		expect(document.querySelector<HTMLElement>(`[data-book-page="${index}"]`)!.inert).toBe(false);
	};
	await page.getByRole('button', { name: 'Next page' }).click();
	await settled(1);
	key(book(), 'ArrowRight');
	await settled(2);
	await expect.element(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
	key(book(), 'ArrowRight');
	await settled(2);
	key(book(), 'Home');
	await settled(0);
	await expect.element(page.getByRole('status')).toHaveTextContent('Page 1 of 3');

	// A drag follows the pointer, and a short one settles back.
	const stage = document.querySelector<HTMLElement>('.stage')!;
	const from = center(sheet(0), 0.8, 0.9);
	fire(sheet(0), 'pointerdown', from.x, from.y);
	fire(window, 'pointermove', from.x - 30, from.y);
	await frame();
	expect(stage.hasAttribute('data-turning')).toBe(true);
	expect(Number(stage.style.getPropertyValue('--p'))).toBeGreaterThan(0);
	expect(Number(stage.style.getPropertyValue('--p'))).toBeLessThan(0.2);
	await new Promise((resolve) => setTimeout(resolve, 120));
	fire(window, 'pointerup', from.x - 30, from.y);
	await settled(0);
	// A long one, starting on a sticker, turns the page for a viewer.
	await drag(spot(0, 0), { x: center(spot(0, 0)).x - 250, y: center(spot(0, 0)).y });
	await settled(1);
	// Dragging the other way goes back. A vertical drag does nothing.
	await drag(sheet(1), { x: from.x + 200, y: from.y }, { pointerType: 'touch' });
	await settled(0);
	await drag(sheet(0), { x: center(sheet(0)).x + 20, y: from.y - 200 }, { pointerType: 'touch' });
	await settled(0);
	// A tap on the outer edge.
	const edge = center(sheet(0), 0.95, 0.8);
	fire(sheet(0), 'pointerdown', edge.x, edge.y);
	fire(window, 'pointerup', edge.x, edge.y);
	await settled(1);
	// A trackpad swipe with its momentum is one page. A vertical scroll is left alone.
	const wheel = (deltaX: number, deltaY = 0) => {
		const event = new WheelEvent('wheel', { deltaX, deltaY, bubbles: true, cancelable: true });
		stage.dispatchEvent(event);
		return event.defaultPrevented;
	};
	expect(wheel(0, 80)).toBe(false);
	for (const delta of [30, 60, 80, 60, 40, 25, 12, 6, 3, 1]) expect(wheel(delta)).toBe(true);
	await settled(2);
	// Nowhere further to go: the browser keeps its own gesture.
	await new Promise((resolve) => setTimeout(resolve, 220));
	expect(wheel(90)).toBe(false);
	// Several presses in one go end on the right page.
	for (const name of ['Home', 'ArrowRight', 'ArrowLeft', 'ArrowRight']) key(book(), name);
	await settled(1);
});

it('opens a spread when there is room and jumps without motion when asked to', async () => {
	reduceMotion();
	const host = narrow(900);
	const view = await render(StickerBook, { book: value(), stickers }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0, 1]);
	expect(book().hasAttribute('data-spread')).toBe(true);
	expect(sheet(0).getAttribute('data-side')).toBe('left');
	expect(sheet(1).getAttribute('data-side')).toBe('right');
	await page.getByRole('button', { name: 'Next page' }).click();
	// The odd last page is on the left with nothing beside it.
	expect(open()).toEqual([2, 3]);
	expect(document.querySelector('[data-book-page="3"] [data-slot="sticker-page"]')).toBeNull();
	expect(document.querySelector('.stage')!.hasAttribute('data-turning')).toBe(false);
	await drag(sheet(2), { x: center(sheet(2)).x + 300, y: center(sheet(2)).y });
	await expect.poll(open).toEqual([0, 1]);
	await view.rerender({ page: 2 });
	await expect.poll(open).toEqual([2, 3]);
	host.style.width = '380px';
	await expect.poll(() => book().hasAttribute('data-spread')).toBe(false);
	expect(open()).toEqual([2]);
});

it('lets the owner move, turn, resize, restack, curl and pocket a sticker, committing whole edits only', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>(),
		oninspect = vi.fn();
	const before = value();
	const host = narrow(380);
	await render(StickerBook, { book: before, stickers, editable: true, onchange, oninspect }, {
		baseElement: host,
		container: host
	} as never);
	await expect
		.element(page.getByRole('button', { name: 'Sun. Sun art', exact: true }))
		.toBeInTheDocument();
	const latest = () => onchange.mock.calls.at(-1)![0];
	const placed = (index: number) => latest().pages[0].placements[index];

	// Dragging shows the sticker under the pointer and commits once, on release.
	const sun = spot(0, 0);
	const box = sheet(0).getBoundingClientRect();
	const start = center(sun);
	fire(sun, 'pointerdown', start.x, start.y);
	fire(window, 'pointermove', start.x + box.width * 0.2, start.y + box.height * 0.1);
	await frame();
	// Only its transform moves while it is in the hand.
	expect(sun.style.left).toBe('30%');
	expect(parseFloat(sun.style.getPropertyValue('--drag-x'))).toBeCloseTo(box.width * 0.2, 3);
	expect(sheet(0).hasAttribute('data-holding')).toBe(true);
	expect(onchange).not.toHaveBeenCalled();
	fire(window, 'pointerup', start.x + box.width * 0.2, start.y + box.height * 0.1);
	await frame();
	expect(onchange).toHaveBeenCalledOnce();
	// It lands on top, in whole wire units, with its unknown field.
	expect(placed(0)).toEqual({ grant: ref('Sun'), x: 5000, y: 4000, sheen: 1, z: 4 });
	// Everything else is passed back untouched, and the input was never changed.
	expect(latest()).toMatchObject({
		$type: 'app.booksky.sticker.book',
		updatedAt: '2026-12-01T00:00:00.000Z'
	});
	expect(placed(1)).toBe(before.pages[0].placements[1]);
	expect(placed(2)).toBe(before.pages[0].placements[2]);
	expect(latest().favorites).toBe(before.favorites);
	expect(sheet(0).hasAttribute('data-holding')).toBe(false);
	await expect.element(page.getByRole('button', { name: 'Undo' })).toBeEnabled();

	// Escape during a drag puts it back without a commit.
	fire(spot(0, 0), 'pointerdown', start.x, start.y);
	fire(window, 'pointermove', start.x + 60, start.y + 60);
	key(document.body, 'Escape');
	await frame();
	expect(onchange).toHaveBeenCalledOnce();
	expect(spot(0, 0).style.left).toBe('50%');

	// Keyboard: arrows move, brackets turn, plus and minus resize. A run is one undo step.
	spot(0, 0).focus();
	key(spot(0, 0), 'ArrowRight');
	key(spot(0, 0), 'ArrowRight');
	key(spot(0, 0), 'ArrowDown', { shiftKey: true });
	expect(placed(0)).toMatchObject({ x: 5200, y: 4500 });
	key(spot(0, 0), ']');
	key(spot(0, 0), '+');
	expect(placed(0)).toMatchObject({ rotation: 150, scale: 110 });
	for (let i = 0; i < 30; i++) key(spot(0, 0), '-');
	expect(placed(0).scale).toBe(50);
	for (let i = 0; i < 14; i++) key(spot(0, 0), '[');
	expect(placed(0).rotation).toBe(1650);

	// Handles on the selected sticker.
	await frame();
	// Two handles for a mouse, and nothing else around the sticker: no outline, no menu.
	const handles = document.querySelectorAll<HTMLElement>('[data-sticker-frame] .handle');
	expect(handles).toHaveLength(2);
	expect(getComputedStyle(document.querySelector('[data-sticker-frame]')!).outlineStyle).toBe(
		'none'
	);
	expect(page.getByRole('button', { name: /options/ }).elements()).toHaveLength(1);
	const middle = center(spot(0, 0));
	const calls = onchange.mock.calls.length;
	const grip = center(handles[1]);
	fire(handles[1], 'pointerdown', grip.x, grip.y);
	fire(
		window,
		'pointermove',
		middle.x + (grip.x - middle.x) * 3,
		middle.y + (grip.y - middle.y) * 3
	);
	await frame();
	expect(onchange).toHaveBeenCalledTimes(calls);
	fire(window, 'pointerup', 0, 0);
	expect(placed(0).scale).toBe(150);
	const knob = center(handles[0]);
	fire(handles[0], 'pointerdown', knob.x, knob.y);
	// A quarter turn around the centre.
	fire(window, 'pointermove', middle.x - (knob.y - middle.y), middle.y + (knob.x - middle.x));
	fire(window, 'pointerup', 0, 0);
	expect(placed(0).rotation).toBe(-1050);

	// The rest is on the keyboard: there is no menu on a sticker.
	spot(0, 0).focus();
	key(spot(0, 0), 'c');
	expect(placed(0).peeling).toBe(true);
	key(spot(0, 0), 'c');
	expect(placed(0).peeling).toBe(false);
	key(spot(0, 0), ',');
	expect(placed(0).z).toBeLessThan(0);
	key(spot(0, 0), '.');
	expect(placed(0).z).toBe(4);
	key(spot(0, 0), 'i');
	expect(oninspect.mock.calls.at(-1)![0].name).toBe('Sun');
	key(spot(0, 0), 'Delete');
	expect(latest().pages[0].placements).toEqual([placed(0), placed(1)]);
	expect(latest().pages[0].placements[0]).toBe(before.pages[0].placements[1]);
	expect(document.querySelectorAll('[data-sticker-pocket-item]')).toHaveLength(3);
	await expect.element(page.getByRole('status')).toHaveTextContent('Sun is back in the pocket');
	// Still a favorite while loose.
	expect(latest().favorites).toEqual(before.favorites);

	// Delete on a focused sticker pockets it too, and dropping one on the pocket.
	spot(0, 1).focus();
	key(spot(0, 1), 'Delete');
	expect(latest().pages[0].placements).toEqual([before.pages[0].placements[1]]);
	expect(Object.isFrozen(before.pages[0].placements)).toBe(true);
});

it('sticks pocket stickers by click and by drag, moves across a spread and back into the pocket', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const host = narrow(900);
	await render(StickerBook, { book: value(), stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0, 1]);
	const latest = () => onchange.mock.calls.at(-1)![0];
	const pocket = page.getByRole('region', { name: 'Pocket' });
	await pocket.getByRole('button', { name: 'Leaf. Leaf art' }).click();
	expect(latest().pages[0].placements).toHaveLength(4);
	expect(latest().pages[0].placements[3]).toMatchObject({ grant: ref('Leaf'), z: 4 });
	// The design's own scale applies: 23% times 150%.
	expect(spot(0, 3).style.width).toBe('34.5%');
	expect(document.activeElement).toBe(spot(0, 3));

	// Peel the other one out of the pocket onto the right page.
	const plum = pocket.getByRole('button', { name: 'Plum. Plum art' }).element();
	await expect.poll(() => plum.querySelector('img')!.naturalWidth).toBeGreaterThan(0);
	const drop = center(sheet(1), 0.25, 0.5);
	const from = center(plum);
	fire(plum.querySelector('img')!, 'pointerdown', from.x, from.y);
	fire(window, 'pointermove', from.x, from.y - 40);
	expect(document.querySelector('[data-sticker-peel]')).not.toBeNull();
	fire(window, 'pointermove', drop.x, drop.y);
	await frame();
	expect(document.querySelector('.stage')!.hasAttribute('data-sticker-over')).toBe(true);
	fire(window, 'pointerup', drop.x, drop.y);
	await frame();
	expect(document.querySelector('[data-sticker-peel]')).toBeNull();
	expect(latest().pages[1].placements).toEqual([{ grant: ref('Plum'), x: 2500, y: 5000 }]);
	// Only the shortcut to the placed favorite is left in the strip.
	expect(document.querySelectorAll('[data-sticker-pocket-item]')).toHaveLength(1);
	expect(document.querySelectorAll('[data-sticker-pocket-item].liftable')).toHaveLength(0);

	// Carry it over the fold to the left page.
	await drag(spot(1, 0), center(sheet(0), 0.5, 0.2));
	expect(latest().pages[1].placements).toEqual([]);
	expect(latest().pages[0].placements[4]).toEqual({ grant: ref('Plum'), x: 5000, y: 2000, z: 5 });
	// And back into the pocket.
	await drag(spot(0, 4), center(pocket.element()));
	expect(latest().pages[0].placements).toHaveLength(4);
	expect(document.querySelectorAll('[data-sticker-pocket-item].liftable')).toHaveLength(1);
	expect(pocket.element().hasAttribute('data-sticker-over')).toBe(false);
});

it('undoes and redoes with buttons and shortcuts, and starts over when the host replaces the book', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const before = value();
	const view = await render(StickerBook, { book: before, stickers, editable: true, onchange });
	await expect
		.element(page.getByRole('button', { name: 'Sun. Sun art', exact: true }))
		.toBeInTheDocument();
	expect(page.getByRole('button', { name: 'Undo' }).elements()).toHaveLength(0);
	spot(0, 0).focus();
	key(spot(0, 0), 'ArrowRight');
	const moved = onchange.mock.calls.at(-1)![0];
	// The host stores the value and passes its own copy back, as a real app does.
	await view.rerender({ book: JSON.parse(JSON.stringify(moved)) });
	await new Promise((resolve) => setTimeout(resolve, 950));
	key(spot(0, 0), ']');
	expect(onchange).toHaveBeenCalledTimes(2);

	await page.getByRole('button', { name: 'Undo' }).click();
	expect(onchange.mock.calls.at(-1)![0].pages[0].placements[0]).toEqual(
		moved.pages[0].placements[0]
	);
	key(book(), 'z', { metaKey: true });
	expect(onchange.mock.calls.at(-1)![0]).toBe(before);
	await expect.element(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
	key(book(), 'z', { ctrlKey: true, shiftKey: true });
	key(book(), 'y', { ctrlKey: true });
	expect(onchange.mock.calls.at(-1)![0].pages[0].placements[0].rotation).toBe(150);
	await expect.element(page.getByRole('button', { name: 'Redo' })).toBeDisabled();
	expect(onchange).toHaveBeenCalledTimes(6);

	// A different book from the host is a fresh start.
	await view.rerender({ book: { pages: [{ placements: [] }] } });
	await expect.poll(() => page.getByRole('button', { name: 'Undo' }).elements().length).toBe(0);
	expect(document.querySelectorAll('[data-sticker-pocket-item]')).toHaveLength(4);
	key(book(), 'z', { metaKey: true });
	expect(onchange).toHaveBeenCalledTimes(6);
});

it('drops a drag when the host replaces the book, so no other sticker is moved or removed', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const host = narrow(900);
	const view = await render(StickerBook, { book: value(), stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0, 1]);
	const pocket = center(document.querySelector('[data-slot="sticker-pocket"]')!);
	const from = center(spot(0, 0));
	// Sun is in the hand, on its way to the pocket.
	fire(spot(0, 0), 'pointerdown', from.x, from.y);
	fire(window, 'pointermove', from.x + 30, from.y + 30);
	await frame();
	expect(sheet(0).hasAttribute('data-holding')).toBe(true);
	// Another device has put Sea where Sun was, in the list and on the page.
	const pages = value().pages.map((entry, index) =>
		index ? entry : { ...entry, placements: [entry.placements[2], entry.placements[0]] }
	);
	await view.rerender({ book: { ...value(), pages } });
	await frame();
	expect(sheet(0).hasAttribute('data-holding')).toBe(false);
	expect(spot(0, 0).style.getPropertyValue('--drag-x')).toBe('');
	fire(window, 'pointermove', pocket.x, pocket.y);
	fire(window, 'pointerup', pocket.x, pocket.y);
	await frame();
	expect(onchange).not.toHaveBeenCalled();
	expect(document.querySelector('[data-sticker-over]')).toBeNull();
	await expect
		.element(page.getByRole('button', { name: 'Sea. Sea art', exact: true }))
		.toBeInTheDocument();

	// A handle that is being dragged lets go the same way.
	spot(0, 1).focus();
	key(spot(0, 1), '.');
	onchange.mockClear();
	await view.rerender({ book: { ...value(), pages } });
	fire(spot(0, 1), 'pointerdown', center(spot(0, 1)).x, center(spot(0, 1)).y);
	fire(window, 'pointerup', center(spot(0, 1)).x, center(spot(0, 1)).y);
	const knob = await expect
		.poll(() => document.querySelector<HTMLElement>('[data-sticker-frame] .handle.scale'))
		.not.toBeNull()
		.then(() => document.querySelector<HTMLElement>('[data-sticker-frame] .handle.scale')!);
	const at = center(knob);
	fire(knob, 'pointerdown', at.x, at.y);
	fire(window, 'pointermove', at.x + 40, at.y + 40);
	await view.rerender({ book: value() });
	fire(window, 'pointerup', at.x + 40, at.y + 40);
	await frame();
	expect(onchange).not.toHaveBeenCalled();
	// The host's own copy of an edit is no reason to let go.
	const again = center(spot(0, 0));
	fire(spot(0, 0), 'pointerdown', again.x, again.y);
	fire(window, 'pointermove', again.x + 30, again.y + 30);
	await frame();
	await view.rerender({ book: JSON.parse(JSON.stringify(value())) });
	await frame();
	expect(sheet(0).hasAttribute('data-holding')).toBe(true);
	fire(window, 'pointerup', again.x + 30, again.y + 30);
	await frame();
	expect(onchange).toHaveBeenCalledOnce();
});

it('undoes and redoes pages and favorites only, keeping what the host has refreshed', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const before = value();
	const view = await render(StickerBook, { book: before, stickers, editable: true, onchange });
	await expect
		.element(page.getByRole('button', { name: 'Sun. Sun art', exact: true }))
		.toBeInTheDocument();
	spot(0, 0).focus();
	key(spot(0, 0), 'ArrowRight');
	const moved = onchange.mock.calls.at(-1)![0];
	// Saved: the host hands the same pages back with what the server made of the record.
	const saved = { ...moved, updatedAt: '2026-12-02T00:00:00.000Z', cid: 'bafy-new' };
	await view.rerender({ book: saved });
	key(book(), 'z', { metaKey: true });
	const undone = onchange.mock.calls.at(-1)![0] as StickerBookValue & Record<string, unknown>;
	expect(undone.pages).toBe(before.pages);
	expect(undone.favorites).toBe(before.favorites);
	expect(undone.updatedAt).toBe('2026-12-02T00:00:00.000Z');
	expect(undone.cid).toBe('bafy-new');
	expect(undone.$type).toBe('app.booksky.sticker.book');
	// And again after that save, forward.
	await view.rerender({ book: { ...undone, cid: 'bafy-newer' } as StickerBookValue });
	key(book(), 'z', { metaKey: true, shiftKey: true });
	const redone = onchange.mock.calls.at(-1)![0] as StickerBookValue & Record<string, unknown>;
	expect(redone.pages).toBe(moved.pages);
	expect(redone.cid).toBe('bafy-newer');
	expect(redone.updatedAt).toBe('2026-12-02T00:00:00.000Z');
	expect(onchange).toHaveBeenCalledTimes(3);
	// A book without favorites does not get any from a later one.
	const bare = { pages: before.pages, note: 'kept' } as StickerBookValue;
	await view.rerender({ book: bare });
	spot(0, 0).focus();
	key(spot(0, 0), 's');
	expect(onchange.mock.calls.at(-1)![0].favorites).toBeDefined();
	key(book(), 'z', { metaKey: true });
	expect(onchange.mock.calls.at(-1)![0]).toBe(bare);
});

it('leaves nothing running and writes nothing when it is removed or replaced mid-gesture', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const used = {
		...value(),
		pages: [
			...value().pages.slice(0, 2),
			{ placements: [{ grant: ref('Plum'), x: 5000, y: 5000 }] }
		]
	};
	const mount = async () => {
		const host = narrow(380);
		const view = await render(
			StickerBook,
			{ book: used, stickers, editable: true, onchange, page: 2 },
			{ baseElement: host, container: host } as never
		);
		await expect.poll(open).toEqual([2]);
		return view;
	};
	const turning = () => document.querySelector('.stage')?.hasAttribute('data-turning');
	// Replaced while a turn that would add pages is on its way: no pages, no turn left over.
	let view = await mount();
	await page.getByRole('button', { name: 'Add pages' }).click();
	await frame();
	expect(turning()).toBe(true);
	await view.rerender({ book: { pages: [{ placements: [] }] }, page: 0 });
	await frame();
	expect(turning()).toBe(false);
	await new Promise((resolve) => setTimeout(resolve, 1100));
	expect(onchange).not.toHaveBeenCalled();
	expect(open()).toEqual([0]);
	view.unmount();

	// Removed in the middle of the same turn, and of a drag.
	view = await mount();
	const listened = vi.spyOn(window, 'addEventListener');
	const signals = () =>
		listened.mock.calls.flatMap(([, , options]) =>
			typeof options === 'object' && options?.signal ? [options.signal] : []
		);
	const at = center(spot(2, 0));
	fire(spot(2, 0), 'pointerdown', at.x, at.y);
	fire(window, 'pointermove', at.x + 30, at.y + 30);
	await frame();
	expect(signals().length).toBeGreaterThan(3);
	expect(signals().some((signal) => !signal.aborted)).toBe(true);
	view.unmount();
	expect(signals().every((signal) => signal.aborted)).toBe(true);
	fire(window, 'pointermove', at.x + 60, at.y + 60);
	fire(window, 'pointerup', at.x + 60, at.y + 60);

	view = await mount();
	await page.getByRole('button', { name: 'Add pages' }).click();
	await frame();
	const frames = vi.spyOn(window, 'requestAnimationFrame');
	view.unmount();
	await new Promise((resolve) => setTimeout(resolve, 1100));
	expect(onchange).not.toHaveBeenCalled();
	// The turn's frames and its watchdog are gone with it.
	expect(frames.mock.calls.filter(([run]) => run.name === 'frame')).toHaveLength(0);

	// A drag across the page, removed before it is let go.
	view = await mount();
	const from = center(sheet(2), 0.8, 0.2);
	fire(sheet(2), 'pointerdown', from.x, from.y);
	fire(window, 'pointermove', from.x - 80, from.y);
	await frame();
	expect(turning()).toBe(true);
	view.unmount();
	fire(window, 'pointermove', from.x - 300, from.y);
	fire(window, 'pointerup', from.x - 300, from.y);
	await new Promise((resolve) => setTimeout(resolve, 900));
	expect(onchange).not.toHaveBeenCalled();
});

it('keeps a page that comes into view cold plain until the turn is through', async () => {
	const host = narrow(380);
	const far = {
		pages: [
			...value().pages,
			{ placements: [] },
			{ placements: [{ grant: ref('Leaf'), x: 5000, y: 5000 }] }
		]
	};
	const golden = stickers.map((sticker) =>
		sticker.name === 'Leaf' ? { ...sticker, material: 'Gold' as const } : sticker
	);
	await render(StickerBook, { book: far, stickers: golden }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0]);
	await expect
		.poll(() => document.querySelector('[data-book-page="0"] [data-sticker-layer][data-painted]'))
		.not.toBeNull();
	const stage = document.querySelector('.stage')!;
	const made = vi.spyOn(document, 'createElement');
	key(book(), 'End');
	await frame();
	await frame();
	await frame();
	// The far page shows its picture, and no material is built for it while the sheet moves.
	expect(stage.hasAttribute('data-turning')).toBe(true);
	expect(document.querySelector('[data-book-page="4"] img')).not.toBeNull();
	expect(document.querySelector('[data-book-page="4"] [data-sticker-layer]')).toBeNull();
	expect(made.mock.calls.filter(([tag]) => tag === 'canvas')).toHaveLength(0);
	// Once the book is still it gets its finish.
	await expect.poll(() => stage.hasAttribute('data-turning'), { timeout: 3000 }).toBe(false);
	await expect
		.poll(() => document.querySelector('[data-book-page="4"] [data-sticker-layer][data-painted]'))
		.not.toBeNull();
});

it('adds, titles, reorders and removes pages without losing unresolved placements', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const before = freeze({ pages: [value().pages[0]], favorites: [] }) as StickerBookValue;
	const host = narrow(380);
	await render(StickerBook, { book: before, stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	reduceMotion();
	const latest = () => onchange.mock.calls.at(-1)![0];
	const menu = async (index: number, name: string) => {
		await page.getByRole('button', { name: `Page ${index} options` }).click();
		return page.getByRole('menuitem', { name });
	};
	// The only page holds a placement that cannot be shown, so it cannot be removed.
	await expect.element(await menu(1, 'Remove page')).toHaveAttribute('data-disabled');
	key(document.activeElement!, 'Escape');
	await expect.poll(() => page.getByRole('menuitem').elements().length).toBe(0);
	await (await menu(1, 'Add page after')).click();
	expect(latest().pages).toEqual([before.pages[0], { placements: [] }]);
	await expect.poll(open).toEqual([1]);

	const title = page.getByRole('textbox', { name: 'Title of page 2' });
	await title.fill('  Pond   life  ');
	key(title.element(), 'Enter');
	await expect.poll(() => latest().pages[1].title).toBe('Pond life');
	await title.fill('');
	title.element().dispatchEvent(new Event('change', { bubbles: true }));
	await expect.poll(() => 'title' in latest().pages[1]).toBe(false);
	// Typing in a title never moves a sticker or turns the page.
	key(title.element(), 'ArrowLeft');
	expect(open()).toEqual([1]);

	await (await menu(2, 'Move earlier')).click();
	expect(latest().pages).toEqual([{ placements: [] }, before.pages[0]]);
	await expect.poll(open).toEqual([0]);
	await page.getByRole('button', { name: 'Next page' }).click();
	await expect.poll(open).toEqual([1]);
	// Removing the filled page pockets its stickers and moves the unresolved one next door.
	await (await menu(2, 'Remove page')).click();
	expect(latest().pages).toEqual([{ placements: [before.pages[0].placements[1]] }]);
	await expect.poll(() => document.querySelectorAll('[data-sticker-pocket-item]').length).toBe(4);
	await expect.poll(open).toEqual([0]);
});

it('keeps favorites first in one pocket strip, starred by a tap, five at most', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const all = [
		...stickers,
		item('Ash', '#495057'),
		item('Rose', '#e64980'),
		item('Moss', '#5c940d')
	];
	const before = freeze({
		pages: [
			{
				placements: [
					{ grant: ref('Sea'), x: 3000, y: 3000 },
					{ grant: ref('Ash'), x: 7000, y: 3000 }
				]
			},
			{ placements: [{ grant: ref('Sun'), x: 5000, y: 5000 }] }
		],
		favorites: [ref('Leaf'), ref('Lost'), ref('Sun'), ref('Sea')]
	}) as StickerBookValue;
	const host = narrow(380);
	const view = await render(
		StickerBook,
		{ book: before, stickers: all, editable: true, onchange },
		{ baseElement: host, container: host } as never
	);
	const latest = () => onchange.mock.calls.at(-1)![0];
	const strip = () =>
		[...document.querySelectorAll('[data-sticker-pocket-item]')].map((element) =>
			element.getAttribute('aria-label')!.replace(/\. \w+ art/, '')
		);
	// Favorites in their order, each once, then the loose stickers. One strip, no second list.
	await expect
		.poll(strip)
		.toEqual([
			'Leaf. Favorite',
			'Sun. Favorite. On a page',
			'Sea. Favorite. On a page',
			'Plum',
			'Rose',
			'Moss'
		]);
	expect(document.querySelector('.favorites, [aria-label^="Favorites"]')).toBeNull();
	expect(document.querySelectorAll('[data-slot="sticker-pocket"]')).toHaveLength(1);
	const star = (name: string) =>
		page.getByRole('button', { name: new RegExp(`favorites: ${name}$`) });
	await expect.element(star('Leaf')).toHaveAttribute('aria-pressed', 'true');
	await expect.element(star('Plum')).toHaveAttribute('aria-pressed', 'false');

	// A tap on a star toggles it and neither lifts nor places the sticker.
	await star('Plum').click();
	expect(onchange).toHaveBeenCalledOnce();
	expect(latest().favorites).toEqual([...before.favorites!, ref('Plum')]);
	expect(latest().pages).toBe(before.pages);
	expect(document.querySelector('[data-sticker-peel]')).toBeNull();
	await expect
		.poll(strip)
		.toEqual([
			'Leaf. Favorite',
			'Sun. Favorite. On a page',
			'Sea. Favorite. On a page',
			'Plum. Favorite',
			'Rose',
			'Moss'
		]);
	// Five, counting the one whose sticker cannot be shown: the rest cannot be starred.
	await expect.element(star('Rose')).toHaveAttribute('aria-disabled', 'true');
	await star('Rose').click({ force: true });
	expect(onchange).toHaveBeenCalledOnce();
	// Unstarring a placed favorite takes its shortcut out of the strip. The unresolved one stays.
	await star('Sun').click();
	expect(latest().favorites).toEqual([ref('Leaf'), ref('Lost'), ref('Sea'), ref('Plum')]);
	await expect.poll(strip).not.toContain('Sun. Favorite. On a page');
	await expect.element(star('Rose')).toHaveAttribute('aria-disabled', 'false');

	// A placed favorite is a way to its page, not a second copy.
	await page.getByRole('button', { name: /^Sea\. .*On a page$/ }).click();
	expect(latest().pages).toBe(before.pages);
	expect(spot(0, 0).getAttribute('aria-pressed')).toBe('true');
	// A loose favorite still sticks like any other, and stays a favorite.
	await page.getByRole('button', { name: /^Leaf\. .*Favorite$/ }).click();
	expect(latest().pages[0].placements).toHaveLength(3);
	expect(latest().favorites).toEqual([ref('Leaf'), ref('Lost'), ref('Sea'), ref('Plum')]);
	// The keyboard stars a placed sticker.
	spot(0, 1).focus();
	key(spot(0, 1), 's');
	expect(latest().favorites).toEqual([
		ref('Leaf'),
		ref('Lost'),
		ref('Sea'),
		ref('Plum'),
		ref('Ash')
	]);

	// A viewer sees loose stickers only: no stars, no shortcuts.
	await view.rerender({ book: latest(), editable: false });
	await expect.poll(strip).toEqual(['Plum', 'Rose', 'Moss']);
	expect(document.querySelector('[data-sticker-star]')).toBeNull();
});

it('starts from the first five as favorites when none are chosen, and writes them on a change', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const all = [...stickers, item('Ash', '#495057'), item('Rose', '#e64980')];
	const host = narrow(380);
	await render(
		StickerBook,
		{ book: { pages: [{ placements: [] }] }, stickers: all, editable: true, onchange },
		{ baseElement: host, container: host } as never
	);
	const pressed = () =>
		[...document.querySelectorAll('[data-sticker-star]')].map(
			(element) => element.getAttribute('aria-pressed') === 'true'
		);
	await expect.poll(pressed).toEqual([true, true, true, true, true, false]);
	// Showing them writes nothing.
	expect(onchange).not.toHaveBeenCalled();
	await page.getByRole('button', { name: 'Remove from favorites: Sea' }).click();
	expect(onchange.mock.calls[0][0].favorites).toEqual([
		ref('Sun'),
		ref('Leaf'),
		ref('Plum'),
		ref('Ash')
	]);
});

it('gives every finish on a page one light and holds still for reduced motion', async () => {
	const host = narrow(900);
	await render(StickerBook, { book: value(), stickers }, {
		baseElement: host,
		container: host
	} as never);
	await expect
		.poll(() => document.querySelector('[data-sticker-layer][data-painted]'))
		.not.toBeNull();
	const box = book().getBoundingClientRect();
	fire(book(), 'pointermove', box.right - 5, box.bottom - 5);
	await expect.poll(() => book().style.getPropertyValue('--sticker-light-x')).toBe('0.68');
	expect(book().style.getPropertyValue('--sticker-light-y')).not.toBe('0');
	book().dispatchEvent(new PointerEvent('pointerleave'));
	await expect.poll(() => book().style.getPropertyValue('--sticker-light-x')).toBe('-0.08');
	// Touch does not move the light.
	fire(book(), 'pointermove', box.right - 5, box.bottom - 5, { pointerType: 'touch' });
	await frame();
	expect(book().style.getPropertyValue('--sticker-light-x')).toBe('-0.08');
	reduceMotion();
	fire(book(), 'pointermove', box.right - 5, box.bottom - 5);
	await frame();
	expect(book().style.getPropertyValue('--sticker-light-x')).toBe('-0.08');
});

it('leans the whole book toward the pointer, a little, and rests when it leaves', async () => {
	const host = narrow(900);
	await render(StickerBook, { book: value(), stickers }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0, 1]);
	const block = document.querySelector<HTMLElement>('.block')!,
		lean = document.querySelector<HTMLElement>('.lean')!,
		pocket = document.querySelector<HTMLElement>('[data-slot="sticker-pocket"]')!;
	const angles = () =>
		[...block.style.transform.matchAll(/rotate[XY]\((-?[\d.]+)deg\)/g)].map((match) =>
			Number(match[1])
		);
	const resting = async () => {
		await expect.poll(() => block.style.transform, { timeout: 4000 }).toBe('');
		expect(lean.style.getPropertyValue('--book-lean-x')).toBe('');
	};
	expect(block.style.transform).toBe('');
	const flat = block.getBoundingClientRect(),
		pocketBox = pocket.getBoundingClientRect();
	fire(book(), 'pointermove', flat.right - 4, flat.bottom - 4);
	// It eases over: never a jump, and never more than four degrees.
	await frame();
	await frame();
	expect(Math.abs(angles()[1])).toBeLessThan(3);
	await expect.poll(() => angles()[1], { timeout: 4000 }).toBeGreaterThan(3.8);
	expect(angles()[1]).toBeLessThanOrEqual(4);
	expect(angles()[0]).toBeLessThan(-2.5);
	expect(angles()[0]).toBeGreaterThanOrEqual(-3);
	expect(block.style.transform).toContain('perspective(');
	// The paper is lit by the same lean, and the pocket and everything around stay put.
	await expect
		.poll(() => Number(lean.style.getPropertyValue('--book-lean-x')))
		.toBeGreaterThan(0.9);
	expect(pocket.getBoundingClientRect()).toEqual(pocketBox);
	expect(lean.getBoundingClientRect().width).toBe(flat.width);
	expect(block.getBoundingClientRect().width).not.toBe(flat.width);
	// Arrived, it stops asking for frames.
	await new Promise((resolve) => setTimeout(resolve, 1200));
	const raf = vi.spyOn(window, 'requestAnimationFrame');
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(raf).not.toHaveBeenCalled();
	raf.mockRestore();
	// Over the pocket the book lies down again, while the light still follows.
	fire(book(), 'pointermove', pocketBox.right - 10, pocketBox.bottom - 6);
	await resting();
	expect(book().style.getPropertyValue('--sticker-light-x')).not.toBe('-0.08');
	fire(book(), 'pointermove', flat.left + 4, flat.top + 4);
	await expect.poll(() => angles()[1], { timeout: 4000 }).toBeLessThan(-3.8);
	book().dispatchEvent(new PointerEvent('pointerleave'));
	await resting();
	expect(block.getBoundingClientRect()).toEqual(flat);

	// A finger tips it too, without the finishes being painted again for a passing touch.
	const touch = { pointerType: 'touch', pointerId: 7 };
	const at = center(sheet(1), 0.8, 0.8);
	fire(sheet(1), 'pointerdown', at.x, at.y, touch);
	await expect.poll(() => angles()[1] ?? 0, { timeout: 4000 }).toBeGreaterThan(1);
	expect(book().style.getPropertyValue('--sticker-light-x')).toBe('-0.08');
	expect(getComputedStyle(document.querySelector('.stage')!).touchAction).toBe('pan-y');
	fire(window, 'pointercancel', at.x, at.y, touch);
	await resting();

	// Still for reduced motion, by mouse and by touch.
	reduceMotion();
	fire(book(), 'pointermove', flat.right - 4, flat.bottom - 4);
	fire(sheet(1), 'pointerdown', at.x, at.y, touch);
	await new Promise((resolve) => setTimeout(resolve, 120));
	expect(block.style.transform).toBe('');
	fire(window, 'pointerup', at.x, at.y, touch);
});

it('holds still under a hand and places a sticker where the pointer is on a leaning book', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const host = narrow(900);
	await render(StickerBook, { book: value(), stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0, 1]);
	const block = document.querySelector<HTMLElement>('.block')!,
		lean = document.querySelector<HTMLElement>('.lean')!;
	const flat = lean.getBoundingClientRect(),
		paper = sheet(0).getBoundingClientRect();
	const middle = { x: flat.left + flat.width / 2, y: flat.top + flat.height / 2 };
	fire(book(), 'pointermove', flat.left + 6, flat.bottom - 6);
	await expect.poll(() => block.style.transform, { timeout: 4000 }).toContain('rotateY(-3.9');
	const leaning = block.style.transform;
	// The maths the book uses is what the browser draws.
	const corner = projectTilt({ x: paper.left, y: paper.top }, middle, -1, 1);
	const drawn = sheet(0).getBoundingClientRect();
	expect(Math.abs(corner.x - drawn.left)).toBeLessThan(6);
	const back = unprojectTilt(corner, middle, -1, 1);
	expect(back.x).toBeCloseTo(paper.left, 3);
	expect(back.y).toBeCloseTo(paper.top, 3);

	// Drag Sun to a point of the paper as it is seen now. It lands on that point.
	const want = { x: 6500, y: 7500 };
	const to = projectTilt(
		{
			x: paper.left + (want.x / 10000) * paper.width,
			y: paper.top + (want.y / 10000) * paper.height
		},
		middle,
		-0.97,
		0.97
	);
	const from = center(spot(0, 0));
	fire(spot(0, 0), 'pointerdown', from.x, from.y);
	for (const t of [0.3, 0.7, 1]) {
		fire(window, 'pointermove', from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
		fire(book(), 'pointermove', from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
		await frame();
		// Nothing moves under the hand.
		expect(block.style.transform).toBe(leaning);
	}
	const carried = spot(0, 0).getBoundingClientRect();
	expect(Math.abs(carried.left + carried.width / 2 - to.x)).toBeLessThan(4);
	expect(Math.abs(carried.top + carried.height / 2 - to.y)).toBeLessThan(4);
	fire(window, 'pointerup', to.x, to.y);
	await frame();
	const placed = onchange.mock.calls.at(-1)![0].pages[0].placements[0];
	expect(Math.abs(placed.x - want.x)).toBeLessThan(60);
	expect(Math.abs(placed.y - want.y)).toBeLessThan(60);
	// Let go, the book follows the pointer again.
	fire(book(), 'pointermove', flat.right - 6, flat.top + 6);
	await expect.poll(() => block.style.transform, { timeout: 4000 }).toContain('rotateY(3.9');

	// A page turn holds it too, and typing a title lays it down.
	const held = block.style.transform;
	key(book(), 'ArrowRight');
	fire(book(), 'pointermove', flat.left + 6, flat.bottom - 6);
	await frame();
	await frame();
	expect(document.querySelector('.stage')!.hasAttribute('data-turning')).toBe(true);
	expect(block.style.transform).toBe(held);
	await expect
		.poll(() => document.querySelector('.stage')!.hasAttribute('data-turning'), { timeout: 3000 })
		.toBe(false);
	await expect.poll(() => block.style.transform, { timeout: 4000 }).toContain('rotateY(-3.9');
});

it('follows the device only when asked to, and never asks for permission itself', async () => {
	const ask = vi.fn(async () => 'granted');
	const had = Object.getOwnPropertyDescriptor(DeviceOrientationEvent, 'requestPermission');
	Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
		value: ask,
		configurable: true
	});
	const listen = vi.spyOn(window, 'addEventListener');
	const host = narrow(380);
	const view = await render(StickerBook, { book: value(), stickers }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0]);
	const block = document.querySelector<HTMLElement>('.block')!;
	const hold = (beta: number, gamma: number, timeStamp: number) => {
		const event = new DeviceOrientationEvent('deviceorientation', { beta, gamma });
		Object.defineProperty(event, 'timeStamp', { value: timeStamp });
		window.dispatchEvent(event);
	};
	const listening = () => listen.mock.calls.some(([type]) => type === 'deviceorientation');
	// Off by default: nothing listens.
	expect(listening()).toBe(false);
	await view.rerender({ orientation: true });
	await expect.poll(listening).toBe(true);
	expect(ask).not.toHaveBeenCalled();
	// How it is held at first is the resting position.
	hold(40, 0, 1000);
	await frame();
	expect(block.style.transform).toBe('');
	hold(40, 20, 2000);
	await expect.poll(() => block.style.transform, { timeout: 4000 }).toContain('rotateY(3.9');
	expect(book().style.getPropertyValue('--sticker-light-x')).toBe('0.72');
	await view.rerender({ orientation: false });
	await expect.poll(() => block.style.transform, { timeout: 4000 }).toBe('');
	// Asking is the host's to do, from a tap.
	expect(stickerOrientationAvailable()).toBe(true);
	expect(await requestStickerOrientation()).toBe(true);
	expect(ask).toHaveBeenCalledTimes(1);
	// Not on a page that is not secure.
	vi.spyOn(window, 'isSecureContext', 'get').mockReturnValue(false);
	expect(stickerOrientationAvailable()).toBe(false);
	expect(await requestStickerOrientation()).toBe(false);
	expect(ask).toHaveBeenCalledTimes(1);
	listen.mockClear();
	await view.rerender({ orientation: true });
	await frame();
	expect(listening()).toBe(false);
	if (had) Object.defineProperty(DeviceOrientationEvent, 'requestPermission', had);
	else delete (DeviceOrientationEvent as { requestPermission?: unknown }).requestPermission;
});

it('renders a page and a pocket on their own, as links, images or buttons', async () => {
	const linked = stickers.map((sticker, i) => (i ? sticker : { ...sticker, href: '/sun' }));
	const single = await render(StickerPage, { page: value().pages[0], stickers: linked, number: 4 });
	await expect.element(page.getByRole('region', { name: 'Page 4: First' })).toBeInTheDocument();
	await expect.element(page.getByRole('heading', { name: 'First' })).toBeInTheDocument();
	await expect
		.element(page.getByRole('link', { name: 'Sun. Sun art' }))
		.toHaveAttribute('href', '/sun');
	await expect.element(page.getByRole('img', { name: 'Sea. Sea art' })).toBeInTheDocument();
	const paper = document.querySelector<HTMLElement>('[data-slot="sticker-page"]')!;
	const { width, height } = paper.getBoundingClientRect();
	expect(width / height).toBeCloseTo(6 / 7, 2);
	await single.unmount();

	const onpick = vi.fn();
	const view = await render(StickerPocket, { stickers: linked, onpick, label: 'Spares' });
	await page.getByRole('region', { name: 'Spares' }).getByRole('button', { name: /Plum/ }).click();
	expect(onpick.mock.calls[0][0].name).toBe('Plum');
	await view.rerender({ stickers: [], onpick: undefined });
	await expect.element(page.getByRole('region', { name: 'Spares' })).toHaveTextContent('Empty');
});

it('keeps touches on liftable stickers from scrolling, and off for viewers', async () => {
	const host = narrow(380);
	const view = await render(StickerBook, { book: value(), stickers, editable: true }, {
		baseElement: host,
		container: host
	} as never);
	await expect
		.element(page.getByRole('button', { name: 'Sun. Sun art', exact: true }))
		.toBeInTheDocument();
	const action = (element: Element) => getComputedStyle(element).touchAction;
	const item = () =>
		document.querySelector('[data-sticker-pocket-item]:not([aria-label$="On a page"])')!;
	// The owner's finger moves the sticker. The paper around it still scrolls and turns.
	expect(action(spot(0, 0))).toBe('none');
	expect(action(item())).toBe('none');
	expect(action(document.querySelector('.stage')!)).toBe('pan-y');
	expect(action(sheet(0))).toBe('auto');
	for (const handle of document.querySelectorAll('[data-sticker-frame] .handle'))
		expect(action(handle)).toBe('none');
	// A press captures the pointer, so the drag survives leaving the sticker.
	const capture = vi.spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {});
	const at = center(spot(0, 0));
	fire(spot(0, 0), 'pointerdown', at.x, at.y, { pointerType: 'touch' });
	expect(capture).toHaveBeenCalledWith(1);
	// While it moves only its transform changes.
	fire(window, 'pointermove', at.x + 40, at.y + 30, { pointerType: 'touch' });
	await frame();
	expect(spot(0, 0).style.getPropertyValue('--drag-x')).toBe('40px');
	expect(spot(0, 0).style.left).toBe('30%');
	const moved = new TouchEvent('touchmove', { bubbles: true, cancelable: true });
	spot(0, 0).dispatchEvent(moved);
	expect(moved.defaultPrevented).toBe(true);
	fire(window, 'pointercancel', at.x, at.y, { pointerType: 'touch' });
	await frame();
	expect(spot(0, 0).style.getPropertyValue('--drag-x')).toBe('');
	expect(spot(0, 0).style.left).toBe('30%');
	const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
	spot(0, 0).dispatchEvent(menu);
	expect(menu.defaultPrevented).toBe(true);

	await view.rerender({ editable: false });
	expect(action(spot(0, 0))).not.toBe('none');
	expect(action(item())).not.toBe('none');
	const kept = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
	spot(0, 0).dispatchEvent(kept);
	expect(kept.defaultPrevented).toBe(false);
});

it('scrolls an overflowing pocket sideways by touch and lifts on a drag that goes up', async () => {
	const many = Array.from({ length: 9 }, (_, i) => item(`Loose${i}`, '#868e96'));
	const host = narrow(300);
	const ondrop = vi.fn();
	const target = document.createElement('div');
	target.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px';
	host.append(target);
	const pocketHost = document.createElement('div');
	pocketHost.style.cssText = 'position:fixed;left:0;top:300px;width:300px';
	host.append(pocketHost);
	await render(
		StickerPocket,
		{ props: { stickers: many, editable: true, target: () => target, ondrop, onpick: vi.fn() } },
		{ baseElement: pocketHost, container: pocketHost } as never
	);
	const row = document.querySelector<HTMLElement>('[data-slot="sticker-pocket"] ul')!;
	const first = document.querySelector<HTMLElement>('[data-sticker-pocket-item]')!;
	await expect.poll(() => first.querySelector('img')!.naturalWidth).toBeGreaterThan(0);
	expect(row.scrollWidth).toBeGreaterThan(row.clientWidth);
	const from = center(first);
	const finger = { pointerType: 'touch', pointerId: 5 };
	fire(first.querySelector('img')!, 'pointerdown', from.x + 100, from.y, finger);
	for (const dx of [-20, -60, -100])
		fire(window, 'pointermove', from.x + 100 + dx, from.y + 3, finger);
	expect(row.scrollLeft).toBe(100);
	expect(document.querySelector('[data-sticker-peel]')).toBeNull();
	fire(window, 'pointerup', from.x, from.y + 3, finger);
	// The tap that ends a scroll picks nothing.
	const click = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
	first.dispatchEvent(click);
	expect(click.defaultPrevented).toBe(true);
	row.scrollLeft = 0;

	// Up and across at once is a lift, not a scroll.
	fire(first.querySelector('img')!, 'pointerdown', from.x, from.y, finger);
	fire(window, 'pointermove', from.x + 30, from.y - 20, finger);
	expect(document.querySelector('[data-sticker-peel]')).not.toBeNull();
	fire(window, 'pointermove', 150, 100, finger);
	await frame();
	expect(row.scrollLeft).toBe(0);
	fire(window, 'pointerup', 150, 100, finger);
	expect(ondrop).toHaveBeenCalledOnce();
	expect(ondrop.mock.calls[0][0].name).toBe('Loose0');
	await expect.poll(() => document.querySelector('[data-sticker-peel]')).toBeNull();
});

it('draws neighbouring pages plainly first and with their materials only once the book is still', async () => {
	const pages = [
		{ placements: [{ grant: ref('Sun'), x: 5000, y: 5000 }] },
		{ placements: [{ grant: ref('Sun'), x: 5000, y: 5000, peeling: true }] }
	];
	const host = narrow(380);
	await render(StickerBook, { book: { pages }, stickers: [stickers[0], stickers[1]] }, {
		baseElement: host,
		container: host
	} as never);
	await expect
		.poll(() => document.querySelector('[data-book-page="0"] [data-sticker-layer][data-painted]'))
		.not.toBeNull();
	// The next page has its picture, but no canvas or curl yet.
	const next = document.querySelector('[data-book-page="1"]')!;
	expect(next.querySelector('img')).not.toBeNull();
	expect(next.querySelector('canvas[data-sticker-layer], [data-sticker-curl]')).toBeNull();
	await expect
		.poll(() => next.querySelector('[data-sticker-layer][data-painted]'), { timeout: 3000 })
		.not.toBeNull();
	await expect.poll(() => next.querySelector('[data-sticker-curl]')).not.toBeNull();
});

it('survives an empty book, and lets the owner start one', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const view = await render(StickerBook, { book: { pages: [] }, stickers: [] });
	await expect.element(page.getByText('No pages yet')).toBeInTheDocument();
	expect(document.querySelector('[data-slot="sticker-pocket"]')).toBeNull();
	await view.rerender({ editable: true, onchange, stickers });
	await page.getByRole('button', { name: /^Sun\. Sun art/ }).click();
	await expect.element(page.getByRole('status')).toHaveTextContent('Add pages first');
	expect(onchange).not.toHaveBeenCalled();
	await page.getByRole('button', { name: 'Add pages' }).click();
	expect(onchange.mock.calls.at(-1)![0]).toEqual({
		pages: [{ placements: [] }, { placements: [] }]
	});
	expect(onchange).toHaveBeenCalledOnce();
	await page.getByRole('button', { name: /^Sun\. Sun art/ }).click();
	expect(onchange.mock.calls.at(-1)![0].pages[0].placements).toEqual([
		{ grant: ref('Sun'), x: 5000, y: 4600 }
	]);
});

it('falls back once from a failing source everywhere, and preloads only the neighbouring pages', async () => {
	const good = art('#0b7285');
	const requests: string[] = [];
	const observer = new MutationObserver(() => {
		for (const img of document.querySelectorAll('img'))
			if (!requests.includes(img.src)) requests.push(img.src);
	});
	observer.observe(document.body, { subtree: true, childList: true, attributes: true });
	const bad = (name: string) => `data:image/png;base64,AAAA${name}`;
	const cdn: StickerBookItem[] = [
		{ ...stickers[0], src: bad('Sun'), fallbackSrc: good },
		{ ...stickers[1], src: bad('Sea'), fallbackSrc: bad('SeaToo') },
		{ ...stickers[2], src: bad('Leaf'), fallbackSrc: good, material: 'Holo' },
		{ ...stickers[3], src: bad('Plum') },
		item('Far', '#123456')
	];
	const far = { placements: [{ grant: ref('Far'), x: 5000, y: 5000 }] };
	const host = narrow(380);
	await render(
		StickerBook,
		{
			book: {
				pages: [value().pages[0], { placements: [] }, far, far],
				favorites: [ref('Sun'), ref('Leaf')]
			},
			stickers: cdn,
			editable: true
		},
		{ baseElement: host, container: host } as never
	);
	const images = (selector: string) =>
		[...document.querySelectorAll<HTMLImageElement>(`${selector} img`)].map((img) => img.src);
	// On the page and in the pocket the working fallback is shown.
	await expect.poll(() => images('[data-book-page="0"]')).toEqual([good]);
	// The strip holds the placed favorite, the loose favorite, and one whose sources both fail.
	await expect.poll(() => images('[data-slot="sticker-pocket"]')).toEqual([good, good]);
	expect(document.querySelectorAll('[data-sticker-pocket-item]')).toHaveLength(3);
	// The fallback is coated like any other artwork.
	await expect
		.poll(() =>
			document.querySelector('[data-slot="sticker-pocket"] [data-sticker-layer][data-painted]')
		)
		.not.toBeNull();
	// Each URL was tried once: no loop between a source and its fallback.
	await new Promise((resolve) => setTimeout(resolve, 200));
	observer.disconnect();
	expect(requests.filter((url) => url === bad('Sea'))).toHaveLength(1);
	expect(requests.filter((url) => url === bad('SeaToo'))).toHaveLength(1);
	expect(images('[data-book-page="0"]')).toEqual([good]);
	// Only the next page is rendered ahead, with low priority. Page 3 and 4 are not fetched.
	expect(document.querySelector('[data-book-page="1"]')).not.toBeNull();
	expect(document.querySelector('[data-book-page="2"]')).toBeNull();
	expect(requests).not.toContain(cdn[4].src);
	await page.getByRole('button', { name: 'Next page' }).click();
	await expect.poll(() => document.querySelector('[data-book-page="2"] img')).not.toBeNull();
	expect(document.querySelector('[data-book-page="2"] img')!.getAttribute('fetchpriority')).toBe(
		'low'
	);
	expect(document.querySelector('[data-book-page="3"]')).toBeNull();
});

it('pinches, twists and moves a sticker with two fingers as one edit', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const host = narrow(380);
	await render(StickerBook, { book: value(), stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect.element(page.getByRole('button', { name: 'Sea. Sea art' })).toBeInTheDocument();
	const sea = spot(0, 2);
	const paper = sheet(0).getBoundingClientRect();
	const c = center(sea);
	const one = { pointerType: 'touch', pointerId: 11 },
		two = { pointerType: 'touch', pointerId: 12, isPrimary: false };
	const style = (name: string) => sea.style.getPropertyValue(name);

	// One finger first, a little to the left of the middle.
	fire(sea, 'pointerdown', c.x - 20, c.y, one);
	// The second lands beside the sticker, on the paper.
	fire(sheet(0), 'pointerdown', c.x + 20, c.y, two);
	await frame();
	expect(sheet(0).hasAttribute('data-holding')).toBe(true);
	expect(Number(style('--pinch'))).toBe(1);
	expect(parseFloat(style('--drag-x'))).toBe(0);
	// Spread to one and a half times, turn a quarter and shift by 30px, all at once.
	fire(window, 'pointermove', c.x + 30, c.y - 30, one);
	fire(window, 'pointermove', c.x + 30, c.y + 30, two);
	await frame();
	expect(Number(style('--pinch'))).toBeCloseTo(1.5, 5);
	expect(parseFloat(style('--twist'))).toBeCloseTo(Math.PI / 2, 5);
	// The point between the fingers was the sticker's centre, so it moved with them.
	expect(parseFloat(style('--drag-x'))).toBeCloseTo(30, 0);
	expect(parseFloat(style('--drag-y'))).toBeCloseTo(0, 0);
	expect(onchange).not.toHaveBeenCalled();

	// The first finger lifts: nothing jumps, and the other carries the sticker on.
	fire(window, 'pointerup', c.x + 30, c.y - 30, one);
	await frame();
	expect(Number(style('--pinch'))).toBeCloseTo(1.5, 5);
	expect(parseFloat(style('--drag-x'))).toBeCloseTo(30, 0);
	expect(onchange).not.toHaveBeenCalled();
	fire(window, 'pointermove', c.x + 30, c.y + 50, two);
	await frame();
	expect(parseFloat(style('--drag-y'))).toBeCloseTo(20, 0);
	expect(Number(style('--pinch'))).toBeCloseTo(1.5, 5);
	// A finger comes back and pinches further, past what a placement allows.
	fire(sheet(0), 'pointerdown', c.x + 30, c.y - 10, { ...two, pointerId: 13 });
	fire(window, 'pointermove', c.x + 30, c.y - 190, { ...two, pointerId: 13 });
	await frame();
	// 120 percent can grow to 200 at most.
	expect(Number(style('--pinch'))).toBeCloseTo(200 / 120, 5);
	fire(window, 'pointerup', c.x + 30, c.y - 190, { ...two, pointerId: 13 });
	fire(window, 'pointerup', c.x + 30, c.y + 50, two);
	await frame();

	// One edit, in whole wire units, with the rest of the placement kept.
	expect(onchange).toHaveBeenCalledOnce();
	const placed = onchange.mock.calls[0][0].pages[0].placements[2];
	expect(placed).toMatchObject({ grant: ref('Sea'), scale: 200, rotation: 150 + 900 });
	expect(Number.isInteger(placed.x) && Number.isInteger(placed.y)).toBe(true);
	expect(sea.isConnected ? style('--pinch') : '').toBe('');
	expect(sheet(0).hasAttribute('data-holding')).toBe(false);
	expect(paper.width).toBeGreaterThan(0);
	await expect.element(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
	key(book(), 'z', { metaKey: true });
	expect(onchange.mock.calls.at(-1)![0].pages[0].placements[2]).toEqual(
		value().pages[0].placements[2]
	);
	await expect.element(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

it('drops a pinch when the touch is cancelled or lost, and ignores one from a viewer', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const host = narrow(380);
	const view = await render(StickerBook, { book: value(), stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect
		.element(page.getByRole('button', { name: 'Sun. Sun art', exact: true }))
		.toBeInTheDocument();
	const sun = spot(0, 0);
	const c = center(sun);
	const one = { pointerType: 'touch', pointerId: 21 },
		two = { pointerType: 'touch', pointerId: 22, isPrimary: false };
	const pinch = () => {
		fire(sun, 'pointerdown', c.x - 15, c.y, one);
		fire(sun, 'pointerdown', c.x + 15, c.y, two);
		fire(window, 'pointermove', c.x - 40, c.y - 10, one);
		fire(window, 'pointermove', c.x + 40, c.y + 10, two);
	};
	pinch();
	await frame();
	expect(Number(sun.style.getPropertyValue('--pinch'))).toBeGreaterThan(1.5);
	// The browser takes both touches away.
	fire(window, 'pointercancel', c.x, c.y, one);
	await frame();
	// One finger is still down and holds the sticker as it is.
	expect(sheet(0).hasAttribute('data-holding')).toBe(true);
	fire(window, 'pointercancel', c.x, c.y, two);
	await frame();
	expect(sun.style.getPropertyValue('--pinch')).toBe('');
	expect(sun.style.getPropertyValue('--twist')).toBe('');
	expect(sheet(0).hasAttribute('data-holding')).toBe(false);
	// Leaving the window or pressing Escape ends it the same way.
	pinch();
	window.dispatchEvent(new Event('blur'));
	await frame();
	expect(sun.style.getPropertyValue('--pinch')).toBe('');
	pinch();
	key(document.body, 'Escape');
	await frame();
	expect(sun.style.getPropertyValue('--pinch')).toBe('');
	expect(onchange).not.toHaveBeenCalled();
	// A mouse never starts a pinch with a second button press elsewhere.
	fire(sun, 'pointerdown', c.x, c.y);
	fire(sheet(0), 'pointerdown', c.x + 60, c.y, { pointerId: 2, isPrimary: false });
	fire(window, 'pointermove', c.x + 30, c.y);
	await frame();
	expect(sun.style.getPropertyValue('--pinch')).toBe('1');
	fire(window, 'pointercancel', c.x, c.y);

	await view.rerender({ editable: false });
	const still = spot(0, 0);
	const before = still.getAttribute('style');
	fire(still, 'pointerdown', c.x - 15, c.y, one);
	fire(still, 'pointerdown', c.x + 15, c.y, two);
	fire(window, 'pointermove', c.x - 40, c.y, one);
	fire(window, 'pointermove', c.x + 40, c.y, two);
	await frame();
	expect(still.getAttribute('style')).toBe(before);
	fire(window, 'pointerup', c.x - 40, c.y, one);
	fire(window, 'pointerup', c.x + 40, c.y, two);
	expect(onchange).not.toHaveBeenCalled();
});

it('folds the turning page with clips and transforms, relighting only the stickers on that sheet', async () => {
	const host = narrow(380);
	// Gold on the page that turns, and gold on the page under it, which lies still.
	const pages = value().pages.map((entry, index) =>
		index === 1 ? { placements: [{ grant: ref('Leaf'), x: 5000, y: 5000 }] } : entry
	);
	const golden = stickers.map((sticker) =>
		sticker.name === 'Leaf' ? { ...sticker, material: 'Gold' as const } : sticker
	);
	await render(StickerBook, { book: { ...value(), pages }, stickers: golden }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0]);
	const stage = document.querySelector<HTMLElement>('.stage')!;
	const layer = (index: number) =>
		document.querySelector<HTMLCanvasElement>(
			`[data-book-page="${index}"] [data-sticker-layer][data-painted]`
		)!;
	// The neighbouring page has its material by now.
	await expect.poll(() => layer(1), { timeout: 4000 }).not.toBeNull();
	await expect.poll(() => layer(0)).not.toBeNull();
	await new Promise((resolve) => setTimeout(resolve, 700));
	const draws = vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage');
	const made = vi.spyOn(document, 'createElement');
	const drawnOn = () =>
		new Set(draws.mock.contexts.map((ctx) => (ctx as CanvasRenderingContext2D).canvas));
	const images = document.querySelectorAll('img').length,
		canvases = document.querySelectorAll('canvas').length;
	const from = center(sheet(0), 0.8, 0.9);
	fire(sheet(0), 'pointerdown', from.x, from.y);
	fire(window, 'pointermove', from.x - 60, from.y - 10);
	await frame();
	await frame();
	// The front of the sheet is cut along the fold; its back is laid over it.
	const front = document.querySelector<HTMLElement>('.leaf.front')!;
	const flap = document.querySelector<HTMLElement>('.stage > .flap')!;
	const first = front.style.clipPath;
	expect(first).toContain('polygon');
	expect(flap.style.transform).toContain('matrix');
	expect(flap.style.clipPath).toContain('polygon');
	expect(document.querySelector<HTMLElement>('.curl .under')!.style.transform).toContain('rotate');
	expect(Number(document.querySelector<HTMLElement>('.curl .cast')!.style.opacity)).toBeGreaterThan(
		0
	);
	// The page underneath shows through at once.
	expect(document.querySelector('.leaf.reveal')!.getAttribute('data-book-page')).toBe('1');
	const early = draws.mock.calls.length;
	fire(window, 'pointermove', from.x - 160, from.y - 40);
	await frame();
	expect(front.style.clipPath).not.toBe(first);
	// The gold on the turning sheet has caught new light, in the canvas it already had. The
	// page under it is not painted again, and nothing is made or fetched for any of it.
	expect(draws.mock.calls.length).toBeGreaterThan(early);
	expect(drawnOn().has(layer(0))).toBe(true);
	expect(drawnOn().has(layer(1))).toBe(false);
	expect(made).not.toHaveBeenCalled();
	expect(document.querySelectorAll('img').length).toBe(images);
	expect(document.querySelectorAll('canvas').length).toBe(canvases);
	// Held still, it costs nothing.
	await frame();
	const held = draws.mock.calls.length;
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(draws.mock.calls.length).toBe(held);
	// Dragged back and released: the page falls back into place and everything is undone.
	fire(window, 'pointermove', from.x - 30, from.y);
	await new Promise((resolve) => setTimeout(resolve, 120));
	fire(window, 'pointerup', from.x - 30, from.y);
	await expect.poll(() => stage.hasAttribute('data-turning'), { timeout: 3000 }).toBe(false);
	expect(open()).toEqual([0]);
	expect(front.style.clipPath).toBe('');
	expect(front.style.transform).toBe('');
	expect(document.querySelector('.stage > .flap, .stage > .curl')).toBeNull();
	expect(stage.style.getPropertyValue('--page-w')).toBe('');
	// The light is back where it was, and then nothing is drawn any more.
	await new Promise((resolve) => setTimeout(resolve, 500));
	const after = draws.mock.calls.length;
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(draws.mock.calls.length).toBe(after);
	expect(drawnOn().has(layer(1))).toBe(false);
	expect(made).not.toHaveBeenCalled();
	expect(document.querySelectorAll('canvas').length).toBe(canvases);
});

it('adds pages by turning on past the end, as one edit and only when the turn goes through', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const before = { ...value(), pages: [...value().pages.slice(0, 2), { placements: [] }] };
	const host = narrow(380);
	const view = await render(
		StickerBook,
		{ book: before, stickers, editable: true, onchange, page: 2 },
		{ baseElement: host, container: host } as never
	);
	await expect.poll(open).toEqual([2]);
	const next = page.getByRole('button', { name: 'Add pages' });
	// The last page is still empty: nothing to turn on from, so no pile of blank paper.
	expect(next.elements()).toHaveLength(0);
	await expect.element(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
	key(book(), 'ArrowRight');
	await frame();
	expect(onchange).not.toHaveBeenCalled();
	// With a sticker on it the page counts as used.
	const titled = {
		...before,
		pages: before.pages.map((p, i) =>
			i === 2 ? { ...p, placements: [{ grant: ref('Plum'), x: 5000, y: 5000 }] } : p
		)
	};
	await view.rerender({ book: titled });
	await expect.element(next).toBeEnabled();

	// A swipe that is let go early is only a look: no edit.
	const from = center(sheet(2), 0.8, 0.9);
	fire(sheet(2), 'pointerdown', from.x, from.y);
	fire(window, 'pointermove', from.x - 40, from.y);
	await frame();
	await frame();
	expect(document.querySelector('.leaf.reveal')!.getAttribute('data-book-page')).toBe('3');
	await new Promise((resolve) => setTimeout(resolve, 120));
	fire(window, 'pointerup', from.x - 40, from.y);
	const stage = document.querySelector('.stage')!;
	await expect.poll(() => stage.hasAttribute('data-turning'), { timeout: 3000 }).toBe(false);
	expect(open()).toEqual([2]);
	expect(onchange).not.toHaveBeenCalled();
	expect(document.querySelector('[data-book-page="3"] [data-slot="sticker-page"]')).toBeNull();

	// Turned through: two pages, one edit, and the book is open on the first of them.
	await next.click();
	await expect.poll(open, { timeout: 3000 }).toEqual([3]);
	expect(onchange).toHaveBeenCalledOnce();
	expect(onchange.mock.calls[0][0].pages).toEqual([
		...titled.pages,
		{ placements: [] },
		{ placements: [] }
	]);
	await expect.element(page.getByRole('status')).toHaveTextContent('2 pages added');
	// The new page is empty, so the next turn just goes to the second new page.
	key(book(), 'ArrowRight');
	await expect.poll(open, { timeout: 3000 }).toEqual([4]);
	key(book(), 'ArrowRight');
	await frame();
	expect(onchange).toHaveBeenCalledOnce();
	// One undo takes both pages away again.
	key(book(), 'z', { metaKey: true });
	expect(onchange.mock.calls.at(-1)![0]).toBe(titled);
	await expect.poll(open).toEqual([2]);

	// The limit holds: at 49 pages only one more fits.
	const many = {
		pages: Array.from({ length: 49 }, () => ({
			placements: [{ grant: ref('Sun'), x: 5000, y: 5000 }]
		}))
	};
	onchange.mockClear();
	await view.rerender({ book: many, page: 48 });
	await expect.poll(open).toEqual([48]);
	key(book(), 'ArrowRight');
	await expect.poll(open, { timeout: 3000 }).toEqual([49]);
	expect(onchange.mock.calls[0][0].pages).toHaveLength(50);
	key(book(), 'ArrowRight');
	await frame();
	expect(onchange).toHaveBeenCalledOnce();
	await expect.element(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

it('fills out an odd spread when turning on, and never adds pages for a viewer or a resize', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const used = (name: string) => ({ placements: [{ grant: ref(name), x: 5000, y: 5000 }] });
	const three = { pages: [used('Sun'), used('Sea'), used('Leaf')] };
	const host = narrow(900);
	const view = await render(
		StickerBook,
		{ book: three, stickers, editable: false, onchange, page: 2 },
		{ baseElement: host, container: host } as never
	);
	await expect.poll(open).toEqual([2, 3]);
	// A viewer's book ends where it ends.
	await expect.element(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
	key(book(), 'ArrowRight');
	await drag(sheet(2), { x: center(sheet(2)).x - 300, y: center(sheet(2)).y });
	host.style.width = '380px';
	await expect.poll(() => book().hasAttribute('data-spread')).toBe(false);
	host.style.width = '900px';
	await expect.poll(() => book().hasAttribute('data-spread')).toBe(true);
	expect(onchange).not.toHaveBeenCalled();

	await view.rerender({ editable: true });
	await page.getByRole('button', { name: 'Add pages' }).click();
	await expect.poll(open, { timeout: 3000 }).toEqual([4, 5]);
	// The missing right-hand page and a whole new spread.
	expect(onchange).toHaveBeenCalledOnce();
	expect(onchange.mock.calls[0][0].pages).toHaveLength(6);
	expect(onchange.mock.calls[0][0].pages.slice(0, 3)).toEqual(three.pages);
});

it('shows a selected sticker whole over the fold and nudges a drop onto its page', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	// Stored half over the fold and half off the outer edge, as an older record might be.
	const clipped = freeze({
		pages: [
			{
				placements: [
					{ grant: ref('Sun'), x: 9900, y: 5000, scale: 200, rotation: 450 },
					{ grant: ref('Sea'), x: 0, y: 0 }
				]
			},
			{ placements: [{ grant: ref('Leaf'), x: 100, y: 9900 }] }
		]
	}) as StickerBookValue;
	const host = narrow(900);
	const view = await render(StickerBook, { book: clipped, stickers, editable: false, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(open).toEqual([0, 1]);
	const spots = (index: number) => sheet(index).querySelector<HTMLElement>('.spots')!;
	// Showing a book never rewrites it, for a viewer or the owner.
	expect(getComputedStyle(spots(0)).overflow).not.toBe('visible');
	await view.rerender({ editable: true });
	await frame();
	expect(spot(0, 0).style.left).toBe('99%');
	expect(onchange).not.toHaveBeenCalled();

	// The owner can still reach it: selected, it and its handles show whole, above the other page.
	spot(0, 0).focus();
	key(spot(0, 0), 'Escape');
	const at = center(spot(0, 0));
	fire(spot(0, 0), 'pointerdown', at.x - 40, at.y);
	fire(window, 'pointerup', at.x - 40, at.y);
	await frame();
	expect(sheet(0).hasAttribute('data-selected')).toBe(true);
	expect(getComputedStyle(spots(0)).overflow).toBe('visible');
	const leaf = (index: number) =>
		document.querySelector<HTMLElement>(`[data-book-page="${index}"]`)!;
	expect(Number(getComputedStyle(leaf(0)).zIndex)).toBeGreaterThan(
		Number(getComputedStyle(leaf(1)).zIndex)
	);
	expect(onchange).not.toHaveBeenCalled();

	// Any edit of that sticker brings it back onto its page. Others are left as they are.
	key(spot(0, 0), 'ArrowUp');
	const fixed = onchange.mock.calls.at(-1)![0].pages[0].placements;
	// 46 percent wide and turned 45 degrees: its half reach is well inside both edges now.
	expect(fixed[0].x).toBeLessThan(7300);
	expect(fixed[0].x).toBeGreaterThan(6500);
	expect(fixed[0]).toMatchObject({ scale: 200, rotation: 450 });
	expect(fixed[1]).toBe(clipped.pages[0].placements[1]);

	// A drop near the fold on the other page lands whole on that page.
	const paper = sheet(1).getBoundingClientRect();
	await drag(spot(0, 1), { x: paper.left + 3, y: paper.top + paper.height / 2 });
	const moved = onchange.mock.calls.at(-1)![0];
	expect(moved.pages[0].placements).toHaveLength(1);
	const landed = moved.pages[1].placements[1];
	expect(landed.grant).toEqual(ref('Sea'));
	expect(landed.x).toBe(1150);
	expect(landed.y).toBe(5000);
});

it('resizes the artwork itself, curled or coated, and not only its frame', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const start = freeze({
		pages: [
			{
				placements: [
					{ grant: ref('Sun'), x: 3000, y: 3000, scale: 200, peeling: true },
					{ grant: ref('Sea'), x: 7000, y: 7000, scale: 200 }
				]
			}
		]
	}) as StickerBookValue;
	const host = narrow(380);
	const view = await render(StickerBook, { book: start, stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	// Sun is gold and curled, Sea a plain image.
	await expect.poll(() => spot(0, 0).querySelector('[data-sticker-curl]')).not.toBeNull();
	const widths = (index: number) => {
		const button = spot(0, index);
		return {
			button: button.offsetWidth,
			art: [
				...button.querySelectorAll<HTMLElement>(
					'img, canvas[data-sticker-layer], [data-sticker-curl]'
				)
			].map((element) => element.offsetWidth)
		};
	};
	const whole = (index: number) => {
		const { button, art } = widths(index);
		expect(art.length).toBeGreaterThan(0);
		for (const width of art) expect(Math.abs(width - button)).toBeLessThanOrEqual(1);
		return button;
	};
	const large = [whole(0), whole(1)];
	// Shrink both to a quarter of their width, below a sticker's own size, by pinch and by key.
	for (const index of [0, 1]) {
		const c = center(spot(0, index));
		const one = { pointerType: 'touch', pointerId: 31 + index * 2 },
			two = { pointerType: 'touch', pointerId: 32 + index * 2, isPrimary: false };
		fire(spot(0, index), 'pointerdown', c.x - 40, c.y, one);
		fire(spot(0, index), 'pointerdown', c.x + 40, c.y, two);
		fire(window, 'pointermove', c.x - 10, c.y, one);
		fire(window, 'pointermove', c.x + 10, c.y, two);
		await frame();
		// While pinching, what is drawn shrinks with the fingers.
		const drawn = spot(0, index).getBoundingClientRect().width;
		expect(drawn).toBeLessThan(large[index] * 0.3);
		for (const element of spot(0, index).querySelectorAll('img, [data-sticker-curl]'))
			expect(element.getBoundingClientRect().width).toBeLessThan(large[index] * 0.3);
		fire(window, 'pointerup', c.x - 10, c.y, one);
		fire(window, 'pointerup', c.x + 10, c.y, two);
		await frame();
		await view.rerender({ book: onchange.mock.calls.at(-1)![0] });
	}
	expect(onchange.mock.calls.at(-1)![0].pages[0].placements.map((p) => p.scale)).toEqual([50, 50]);
	// Afterwards the image, its coating and its curl all have the new size.
	await expect.poll(() => whole(0)).toBeLessThan(large[0] * 0.3);
	await expect.poll(() => whole(1)).toBeLessThan(large[1] * 0.3);
	await new Promise((resolve) => setTimeout(resolve, 300));
	expect(whole(0)).toBeCloseTo(large[0] / 4, -1);
	expect(spot(0, 0).querySelector('[data-sticker-curl]')).not.toBeNull();
	// And back up with the mouse handle.
	spot(0, 1).focus();
	key(spot(0, 1), '+');
	key(spot(0, 1), '+');
	await view.rerender({ book: onchange.mock.calls.at(-1)![0] });
	await expect.poll(() => whole(1)).toBeGreaterThan(large[1] * 0.3);
});

it('turns and sizes the selected sticker with two fingers anywhere on the paper', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const host = narrow(380);
	await render(StickerBook, { book: value(), stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect
		.element(page.getByRole('button', { name: 'Sea. Sea art', exact: true }))
		.toBeInTheDocument();
	const paper = sheet(0);
	const blank = center(paper, 0.3, 0.9);
	const one = { pointerType: 'touch', pointerId: 41 },
		two = { pointerType: 'touch', pointerId: 42, isPrimary: false };
	// Nothing selected: two fingers on blank paper are not ours.
	fire(paper, 'pointerdown', blank.x, blank.y, one);
	fire(paper, 'pointerdown', blank.x + 60, blank.y, two);
	fire(window, 'pointermove', blank.x + 120, blank.y, two);
	await frame();
	expect(paper.hasAttribute('data-holding')).toBe(false);
	fire(window, 'pointercancel', blank.x, blank.y, one);
	fire(window, 'pointerup', blank.x + 120, blank.y, two);
	await new Promise((resolve) => setTimeout(resolve, 700));

	// Select by tap. The lifted look and a curled corner show it, with no outline.
	const sea = spot(0, 2);
	const at = center(sea);
	fire(sea, 'pointerdown', at.x, at.y, one);
	fire(window, 'pointerup', at.x, at.y, one);
	await frame();
	expect(sea.getAttribute('aria-pressed')).toBe('true');
	await expect.poll(() => sea.querySelector('[data-sticker-curl]')).not.toBeNull();
	expect(getComputedStyle(sea.querySelector('.lift')!).filter).toContain('drop-shadow');
	// The first finger on blank paper does not let go of it.
	fire(paper, 'pointerdown', blank.x, blank.y, one);
	await frame();
	expect(sea.getAttribute('aria-pressed')).toBe('true');
	fire(paper, 'pointerdown', blank.x + 60, blank.y, two);
	await frame();
	expect(paper.hasAttribute('data-holding')).toBe(true);
	// Spread by half and turn a quarter, moving 20px up as a pair.
	const mid = { x: blank.x + 30, y: blank.y - 20 };
	fire(window, 'pointermove', mid.x, mid.y - 45, one);
	fire(window, 'pointermove', mid.x, mid.y + 45, two);
	await frame();
	expect(Number(sea.style.getPropertyValue('--pinch'))).toBeCloseTo(1.5, 5);
	expect(parseFloat(sea.style.getPropertyValue('--twist'))).toBeCloseTo(Math.PI / 2, 5);
	// It turns where it is and moves only as far as the fingers did.
	expect(parseFloat(sea.style.getPropertyValue('--drag-x'))).toBeCloseTo(0, 0);
	expect(parseFloat(sea.style.getPropertyValue('--drag-y'))).toBeCloseTo(-20, 0);
	expect(document.querySelector('.stage')!.hasAttribute('data-turning')).toBe(false);
	fire(window, 'pointerup', mid.x, mid.y - 45, one);
	fire(window, 'pointerup', mid.x, mid.y + 45, two);
	await frame();
	expect(onchange).toHaveBeenCalledOnce();
	const placed = onchange.mock.calls[0][0].pages[0].placements[2];
	expect(placed).toMatchObject({ scale: 180, rotation: 1050, x: 7000 });
	// Still selected, so it can be adjusted again. One finger tapping blank paper lets it go.
	expect(spot(0, 2).getAttribute('aria-pressed')).toBe('true');
	fire(paper, 'pointerdown', blank.x, blank.y, one);
	fire(window, 'pointerup', blank.x, blank.y, one);
	await frame();
	expect(spot(0, 2).getAttribute('aria-pressed')).toBe('false');
	// The temporary corner smooths down again, and was never written to the book.
	await expect
		.poll(() => spot(0, 2).querySelector('[data-sticker-curl]'), { timeout: 3000 })
		.toBeNull();
	expect('peeling' in placed).toBe(false);
});

it('rolls a dropped sticker onto the paper and leaves a persisted curl alone', async () => {
	const onchange = vi.fn<(book: StickerBookValue) => void>();
	const start = freeze({
		pages: [
			{
				placements: [
					{ grant: ref('Sun'), x: 3000, y: 3000 },
					{ grant: ref('Sea'), x: 7000, y: 7000, peeling: true }
				]
			}
		]
	}) as StickerBookValue;
	const host = narrow(380);
	const view = await render(StickerBook, { book: start, stickers, editable: true, onchange }, {
		baseElement: host,
		container: host
	} as never);
	await expect.poll(() => spot(0, 1).querySelector('[data-sticker-curl]')).not.toBeNull();
	expect(spot(0, 0).querySelector('[data-sticker-curl]')).toBeNull();
	const animate = vi.spyOn(Element.prototype, 'animate');
	const render2d = vi.spyOn(CanvasRenderingContext2D.prototype, 'clip');
	await drag(spot(0, 0), center(sheet(0), 0.5, 0.5));
	await view.rerender({ book: onchange.mock.calls.at(-1)![0] });
	// The shadow closes up while the sticker is rolled down from a wide curl to a small one.
	expect(animate).toHaveBeenCalled();
	const keyframes = animate.mock.calls.at(-1)![0] as Keyframe[];
	expect(JSON.stringify(keyframes)).not.toContain('scale(');
	await expect.poll(() => spot(0, 0).querySelector('[data-sticker-curl]')).not.toBeNull();
	await expect.poll(() => render2d.mock.calls.length, { timeout: 2000 }).toBeGreaterThan(8);
	// Still selected, it keeps a lifted corner. That is not written anywhere.
	await new Promise((resolve) => setTimeout(resolve, 500));
	expect(spot(0, 0).querySelector('[data-sticker-curl]')).not.toBeNull();
	expect(onchange.mock.calls.at(-1)![0].pages[0].placements[0].peeling).toBeUndefined();
	expect(onchange).toHaveBeenCalledOnce();
	// Picked up again at once, nothing is left behind and it follows the hand.
	const again = center(spot(0, 0));
	fire(spot(0, 0), 'pointerdown', again.x, again.y);
	fire(window, 'pointermove', again.x + 30, again.y);
	await frame();
	expect(spot(0, 0).style.getPropertyValue('--drag-x')).toBe('30px');
	fire(window, 'pointercancel', again.x, again.y);
	// Deselect: the corner goes flat. The other sticker's own curl stays.
	key(spot(0, 0), 'Escape');
	await expect
		.poll(() => spot(0, 0).querySelector('[data-sticker-curl]'), { timeout: 3000 })
		.toBeNull();
	expect(spot(0, 1).querySelector('[data-sticker-curl]')).not.toBeNull();

	// With reduced motion a drop just lands.
	reduceMotion();
	animate.mockClear();
	await drag(spot(0, 0), center(sheet(0), 0.3, 0.6));
	expect(animate).not.toHaveBeenCalled();
});

it('draws Booksky designs live on open pages and in the pocket, and keeps their previews otherwise', async () => {
	const look = readBookskyLook({
		art: { $type: 'app.booksky.sticker.defs#emojiArt', emoji: '⭐' },
		finish: 'foil',
		renderer: 1,
		edge: 'none'
	}).look!;
	const preview = art('#adb5bd'),
		clean = art('#e8364f');
	const bad = (name: string) => `data:image/png;base64,${btoa(name)}`;
	const designs: StickerBookItem[] = [
		// The CDN copy of the clean image fails; the app's own copy is drawn.
		item('Foil', '#000', {
			src: bad('unused'),
			booksky: { look, preview: [preview], image: [bad('cdn'), clean] }
		}),
		// No clean image loads: the finished preview stays, uncoated.
		item('Gone', '#000', {
			src: preview,
			booksky: { look, preview: [preview], image: [bad('cdn'), bad('own')] }
		}),
		// Unsupported designs reach the book without a look and show `src` as before.
		item('Plain', '#000', { src: preview })
	];
	const pages = [
		{
			placements: [
				{ grant: ref('Foil'), x: 3000, y: 3000 },
				{ grant: ref('Gone'), x: 7000, y: 3000 },
				{ grant: ref('Plain'), x: 5000, y: 7000, peeling: true }
			]
		},
		{ placements: [] },
		{ placements: [] },
		{ placements: [{ grant: ref('Foil'), x: 5000, y: 5000 }] }
	];
	const host = narrow(380);
	await render(StickerBook, { book: { pages }, stickers: designs, editable: true }, {
		baseElement: host,
		container: host
	} as never);
	const live = spot(0, 0);
	await expect.poll(() => live.querySelector('[data-sticker-layer][data-painted]')).not.toBeNull();
	expect(live.querySelector<HTMLImageElement>('img.clean')!.src).toBe(clean);
	const shownPreview = live.querySelector<HTMLImageElement>('img.preview')!;
	expect(shownPreview.src).toBe(preview);
	expect(getComputedStyle(shownPreview).opacity).toBe('0');
	// The failed design shows its preview and nothing else.
	await expect.poll(() => spot(0, 1).querySelector('img.clean')).toBeNull();
	const gone = spot(0, 1).querySelectorAll('img');
	expect(gone).toHaveLength(1);
	expect(gone[0].src).toBe(preview);
	expect(spot(0, 1).querySelector('[data-sticker-layer]')).toBeNull();
	expect(getComputedStyle(gone[0]).opacity).toBe('1');
	// A plain design curls like any sticker.
	await expect.poll(() => spot(0, 2).querySelector('[data-sticker-curl]')).not.toBeNull();
	// Default favorites put the designs in the pocket strip too, drawn by the same renderer.
	await expect
		.poll(() =>
			document.querySelector(
				'[data-slot="sticker-pocket"] img.clean + [data-sticker-layer][data-painted]'
			)
		)
		.not.toBeNull();
	// A page that is not near the open one is not drawn at all.
	expect(document.querySelector('[data-book-page="3"]')).toBeNull();
	// The live design curls from its painted frame, with the preview hidden beneath it.
	spot(0, 0).click();
	await expect.poll(() => live.querySelector('[data-sticker-curl]')).not.toBeNull();
	expect(getComputedStyle(shownPreview).opacity).toBe('0');
});
