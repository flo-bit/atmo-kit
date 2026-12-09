import { page, userEvent } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import EmojiPicker from '../lib/components/EmojiPicker.svelte';
import '../routes/layout.css';

const shadow = () => document.querySelector('emoji-picker')?.shadowRoot ?? null;

it('loads lazily without changing size and keeps its category row at the bottom', async () => {
	const { container } = render(EmojiPicker, { onselect: vi.fn() });
	const root = container.querySelector<HTMLElement>('[data-slot="emoji-picker"]')!;
	const before = root.getBoundingClientRect();
	await expect.poll(shadow).not.toBeNull();
	const after = root.getBoundingClientRect();
	expect([after.width, after.height]).toEqual([before.width, before.height]);
	const tabs = page.getByRole('tab');
	expect(tabs.elements()).toHaveLength(9);
	const row = page.getByRole('tablist', { name: 'Categories' }).element().getBoundingClientRect();
	expect(row.bottom).toBeCloseTo(after.bottom, 0);
	// The picker's own emoji tabs are hidden behind Kit's row.
	expect(getComputedStyle(shadow()!.querySelector('.nav')!).display).toBe('none');
	await expect
		.element(page.getByRole('tab', { name: 'Smileys and emoticons' }))
		.toHaveAttribute('aria-selected', 'true');
});

it('jumps between categories by pointer and keyboard', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	await expect.poll(shadow).not.toBeNull();
	const flags = page.getByRole('tab', { name: 'Flags' });
	await expect.element(flags).toBeEnabled();
	await flags.click();
	await expect.element(flags).toHaveAttribute('aria-selected', 'true');
	await expect
		.poll(() => shadow()!.querySelector('.tabpanel')!.getAttribute('aria-label'))
		.toBe('Flags');
	await userEvent.keyboard('{ArrowRight}');
	const smileys = page.getByRole('tab', { name: 'Smileys and emoticons' });
	await expect.element(smileys).toHaveFocus();
	await userEvent.keyboard('{End}');
	await expect.element(flags).toHaveFocus();
	await userEvent.keyboard('{ArrowLeft}{Enter}');
	await expect
		.element(page.getByRole('tab', { name: 'Symbols' }))
		.toHaveAttribute('aria-selected', 'true');
});

it('opens the skin tones on an opaque, bordered surface', async () => {
	render(EmojiPicker, { onselect: vi.fn() });
	await expect.poll(shadow).not.toBeNull();
	shadow()!.querySelector<HTMLButtonElement>('#skintone-button')!.click();
	const list = shadow()!.querySelector<HTMLElement>('#skintone-list')!;
	await expect.poll(() => list.getAttribute('aria-hidden')).toBe('false');
	const style = getComputedStyle(list);
	expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
	expect(style.backgroundColor).not.toBe('transparent');
	expect(style.borderTopWidth).toBe('1px');
	expect(style.boxShadow).not.toBe('none');
});
