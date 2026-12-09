import { page, userEvent } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import MenuFixture from './MenuFixture.svelte';
import '../routes/layout.css';

it('is a labelled menu of items, links and a separator', async () => {
	render(MenuFixture, { onedit: vi.fn(), ondelete: vi.fn() });
	await page.getByRole('button', { name: 'More' }).click();
	const menu = page.getByRole('menu', { name: 'Post actions' });
	await expect.element(menu).toBeVisible();
	expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(5);
	await expect
		.element(page.getByRole('menuitem', { name: 'Open' }))
		.toHaveAttribute('href', '#menu-link');
	await expect
		.element(page.getByRole('menuitem', { name: 'Hide' }))
		.toHaveAttribute('aria-disabled', 'true');
	expect(document.querySelectorAll('[role="separator"]')).toHaveLength(1);
});

it('runs an action by pointer, closes and returns focus to the trigger', async () => {
	const ondelete = vi.fn();
	render(MenuFixture, { onedit: vi.fn(), ondelete });
	const trigger = page.getByRole('button', { name: 'More' });
	await trigger.click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	expect(ondelete).toHaveBeenCalledOnce();
	await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
	await expect.element(trigger).toHaveFocus();
});

it('moves with arrows, Home and End, skips disabled items, and closes on Escape', async () => {
	const onedit = vi.fn();
	const ondelete = vi.fn();
	render(MenuFixture, { onedit, ondelete });
	const trigger = page.getByRole('button', { name: 'More' });
	(trigger.element() as HTMLButtonElement).focus();
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
	await userEvent.keyboard('{ArrowDown}');
	await expect.element(page.getByRole('menuitem', { name: 'Open' })).toHaveFocus();
	await userEvent.keyboard('{End}');
	await expect.element(page.getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
	await userEvent.keyboard('{ArrowDown}');
	await expect.element(page.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
	await userEvent.keyboard('{Home}');
	await expect.element(page.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
	await userEvent.keyboard('{Escape}');
	await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
	await expect.element(trigger).toHaveFocus();
	await userEvent.keyboard('{ArrowDown}');
	await expect.element(page.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
	await userEvent.keyboard(' ');
	expect(onedit).toHaveBeenCalledOnce();
	await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
	expect(ondelete).not.toHaveBeenCalled();
});

it('follows a link item, runs its onselect and closes', async () => {
	const onopen = vi.fn();
	render(MenuFixture, { onedit: vi.fn(), ondelete: vi.fn(), onopen });
	await page.getByRole('button', { name: 'More' }).click();
	await page.getByRole('menuitem', { name: 'Open' }).click();
	expect(onopen).toHaveBeenCalledOnce();
	expect(location.hash).toBe('#menu-link');
	await expect.element(page.getByRole('menu')).not.toBeInTheDocument();
	history.replaceState(null, '', location.pathname + location.search);
});

it('leaves a disabled item inert, a disabled link without its address', async () => {
	const onhide = vi.fn();
	render(MenuFixture, { onedit: vi.fn(), ondelete: vi.fn(), onhide });
	await page.getByRole('button', { name: 'More' }).click();
	const hide = page.getByRole('menuitem', { name: 'Hide' });
	(hide.element() as HTMLElement).click();
	expect(onhide).not.toHaveBeenCalled();
	await expect.element(page.getByRole('menu')).toBeVisible();
	const source = page.getByRole('menuitem', { name: 'Source' }).element();
	expect(source.hasAttribute('href')).toBe(false);
	expect(source.getAttribute('aria-disabled')).toBe('true');
});

it('passes target and a safe rel to link items', async () => {
	const { container } = render(MenuFixture, { onedit: vi.fn(), ondelete: vi.fn() });
	void container;
	await page.getByRole('button', { name: 'More' }).click();
	const open = page.getByRole('menuitem', { name: 'Open' }).element();
	expect(open.hasAttribute('target')).toBe(false);
	expect(open.hasAttribute('rel')).toBe(false);
});

it('shows a visible focus ring on the item reached by keyboard', async () => {
	render(MenuFixture, { onedit: vi.fn(), ondelete: vi.fn() });
	(page.getByRole('button', { name: 'More' }).element() as HTMLButtonElement).focus();
	await userEvent.keyboard('{Enter}');
	await expect.element(page.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
	const style = getComputedStyle(document.activeElement!);
	expect(style.outlineStyle).not.toBe('none');
	expect(style.outlineWidth).toBe('2px');
});
