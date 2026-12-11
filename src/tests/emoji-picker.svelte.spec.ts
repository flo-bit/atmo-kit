import { page, userEvent } from 'vitest/browser';
import { beforeEach, expect, it, vi } from 'vitest';
import emojiData from 'emoji-picker-element-data/en/emojibase/data.json?raw';
import { render } from 'vitest-browser-svelte';
import EmojiPicker from '../lib/components/EmojiPicker.svelte';
import '../routes/layout.css';

// Use the full dataset without relying on jsDelivr. Keep the picker's real IndexedDB flow.
beforeEach(() => {
	const fetch = window.fetch.bind(window);
	const spy = vi.spyOn(window, 'fetch').mockImplementation((input, init) => {
		if (!String(input).startsWith('https://cdn.jsdelivr.net/npm/emoji-picker-element-data@'))
			return fetch(input, init);
		return Promise.resolve(
			new Response(init?.method === 'HEAD' ? null : emojiData, {
				headers: { 'Content-Type': 'application/json', ETag: '"local"' }
			})
		);
	});
	return () => spy.mockRestore();
});

const shadow = () => document.querySelector('emoji-picker')?.shadowRoot ?? null;
const inside = () => shadow()?.activeElement ?? null;
async function loaded() {
	await customElements.whenDefined('emoji-picker');
	// The grid and favorites populate from separate async database reads.
	await expect.poll(() => shadow()?.querySelector('.tabpanel button.emoji') ?? null).not.toBeNull();
	const root = shadow()!;
	await expect.poll(() => root.querySelector('.favorites button.emoji')).not.toBeNull();
	return root;
}

it('finds every part of emoji-picker-element it styles or drives', async () => {
	// Kit reaches into the element's shadow DOM; an upgrade that renames these must fail here.
	render(EmojiPicker, { onselect: vi.fn() });
	const root = await loaded();
	for (const selector of [
		'.picker',
		'.pad-top',
		'.search-row',
		'input.search#search',
		'.skintone-button-wrapper',
		'button#skintone-button',
		'.skintone-list#skintone-list',
		'.nav',
		'.nav-button[data-group-id="0"][aria-selected="true"]',
		'.nav-button[data-group-id="9"]',
		'.indicator-wrapper',
		'.tabpanel',
		'.tabpanel .category',
		'.tabpanel button.emoji',
		'.message'
	])
		expect(root.querySelector(selector), selector).not.toBeNull();
	expect(root.querySelectorAll('.nav-button')).toHaveLength(9);
});

it('loads lazily without changing size and keeps its category row at the bottom', async () => {
	const { container } = render(EmojiPicker, { onselect: vi.fn() });
	const root = container.querySelector<HTMLElement>('[data-slot="emoji-picker"]')!;
	const before = root.getBoundingClientRect();
	const shadowRoot = await loaded();
	const after = root.getBoundingClientRect();
	expect([after.width, after.height]).toEqual([before.width, before.height]);
	expect(page.getByRole('tab').elements()).toHaveLength(9);
	const row = page.getByRole('tablist', { name: 'Categories' }).element().getBoundingClientRect();
	expect(row.bottom).toBeCloseTo(after.bottom, 0);
	// The picker's own emoji tabs are hidden behind Kit's row.
	expect(getComputedStyle(shadowRoot.querySelector('.nav')!).display).toBe('none');
	await expect
		.element(page.getByRole('tab', { name: 'Smileys and emoticons' }))
		.toHaveAttribute('aria-selected', 'true');
});

it('jumps between categories by pointer and keyboard', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	const root = await loaded();
	const flags = page.getByRole('tab', { name: 'Flags' });
	await flags.click();
	await expect.element(flags).toHaveAttribute('aria-selected', 'true');
	await expect
		.poll(() => root.querySelector('.tabpanel')!.getAttribute('aria-label'))
		.toBe('Flags');
	await userEvent.keyboard('{ArrowRight}');
	await expect.element(page.getByRole('tab', { name: 'Smileys and emoticons' })).toHaveFocus();
	await userEvent.keyboard('{End}');
	await expect.element(flags).toHaveFocus();
	await userEvent.keyboard('{ArrowLeft}{Enter}');
	await expect
		.element(page.getByRole('tab', { name: 'Symbols' }))
		.toHaveAttribute('aria-selected', 'true');
});

it('shows a visible focus ring on the category tabs', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	await loaded();
	await page.getByRole('tab', { name: 'Flags' }).click();
	await userEvent.keyboard('{ArrowLeft}');
	const tab = page.getByRole('tab', { name: 'Symbols' }).element();
	expect(document.activeElement).toBe(tab);
	const style = getComputedStyle(tab);
	expect(style.outlineStyle).not.toBe('none');
	expect(style.outlineWidth).toBe('2px');
});

it('opens the skin tones on a surface that is fully visible', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	const root = await loaded();
	root.querySelector<HTMLButtonElement>('#skintone-button')!.click();
	const list = root.querySelector<HTMLElement>('#skintone-list')!;
	await expect.poll(() => list.getAttribute('aria-hidden')).toBe('false');
	const style = getComputedStyle(list);
	expect(style.backgroundColor).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
	expect(style.boxShadow).not.toBe('none');
	// Once it has slid in, nothing of the picker's top padding paints over the list's top
	// border (the skin tone button sits on the list by design).
	const padding = root.querySelector('.pad-top')!.getBoundingClientRect().bottom;
	await expect.poll(() => list.getBoundingClientRect().top).toBeGreaterThanOrEqual(padding);
	const box = list.getBoundingClientRect();
	const top = root.elementFromPoint(box.left + box.width / 2, box.top + 0.5);
	expect(top?.closest('.pad-top') ?? null).toBeNull();
	expect(
		top === list || list.contains(top) || top?.closest('.skintone-button-wrapper')
	).toBeTruthy();
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => list.getAttribute('aria-hidden')).toBe('true');
});

it('passes the chosen emoji to onselect by click and by Enter', async () => {
	const onselect = vi.fn();
	render(EmojiPicker, { onselect });
	const root = await loaded();
	const first = root.querySelector<HTMLButtonElement>('.tabpanel button.emoji')!;
	first.click();
	await expect.poll(() => onselect.mock.calls.length).toBe(1);
	expect(onselect).toHaveBeenLastCalledWith('😀');
	first.focus();
	await userEvent.keyboard('{ArrowRight}{Enter}');
	await expect.poll(() => onselect.mock.calls.length).toBe(2);
	expect(onselect).toHaveBeenLastCalledWith('😃');
});

it('moves across rows with the arrow keys', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	const root = await loaded();
	const items = [...root.querySelectorAll<HTMLButtonElement>('.tabpanel button.emoji')];
	items[1].focus();
	await userEvent.keyboard('{ArrowDown}');
	// Eight columns: one row down is eight emoji on, in the same column.
	expect(inside()).toBe(items[9]);
	expect(items[9].getBoundingClientRect().left).toBeCloseTo(
		items[1].getBoundingClientRect().left,
		0
	);
	await userEvent.keyboard('{ArrowUp}{ArrowLeft}');
	expect(inside()).toBe(items[0]);
	await userEvent.keyboard('{End}');
	expect(inside()).toBe(items.at(-1));
});

it('tabs once through search, skin tone, grid, favourites and categories', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	const root = await loaded();
	const tabbable = () =>
		[
			...root.querySelectorAll<HTMLElement>('.tabpanel button.emoji, .favorites button.emoji')
		].filter((item) => item.tabIndex === 0);
	// One stop in the grid and one in the favourites.
	expect(tabbable()).toHaveLength(2);
	root.querySelector<HTMLInputElement>('#search')!.focus();
	const stops: string[] = [];
	for (let i = 0; i < 4; i++) {
		await userEvent.keyboard('{Tab}');
		const at = inside() as HTMLElement | null;
		stops.push(
			at
				? at.closest('.favorites')
					? 'favourites'
					: at.closest('.tabpanel')
						? 'grid'
						: at.id
				: (document.activeElement?.getAttribute('role') ?? '')
		);
	}
	expect(stops).toEqual(['skintone-button', 'grid', 'favourites', 'tab']);
	await expect.element(page.getByRole('tab', { name: 'Smileys and emoticons' })).toHaveFocus();

	// The Tab stop follows the arrow keys and survives a category change.
	const items = [...root.querySelectorAll<HTMLButtonElement>('.tabpanel button.emoji')];
	items[0].focus();
	await userEvent.keyboard('{ArrowRight}{ArrowRight}');
	expect(tabbable().filter((item) => item.closest('.tabpanel'))).toEqual([items[2]]);
	await page.getByRole('tab', { name: 'Flags' }).click();
	await expect
		.poll(() => root.querySelector('.tabpanel')!.getAttribute('aria-label'))
		.toBe('Flags');
	await expect.poll(() => tabbable().filter((item) => item.closest('.tabpanel')).length).toBe(1);

	// And search results.
	const search = root.querySelector<HTMLInputElement>('#search')!;
	search.focus();
	await userEvent.keyboard('heart');
	await expect
		.poll(() => root.querySelector('.tabpanel')!.getAttribute('aria-label'))
		.toBe('Search results');
	await expect.poll(() => tabbable().filter((item) => item.closest('.tabpanel')).length).toBe(1);
	await userEvent.keyboard('{Tab}{Tab}');
	expect((inside() as HTMLElement).closest('.tabpanel')).not.toBeNull();
});
