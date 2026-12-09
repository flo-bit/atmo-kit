import { page, userEvent } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import MenuFixture from './MenuFixture.svelte';

it('is a labelled menu of items, links and a separator', async () => {
	render(MenuFixture, { onedit: vi.fn(), ondelete: vi.fn() });
	await page.getByRole('button', { name: 'More' }).click();
	const menu = page.getByRole('menu', { name: 'Post actions' });
	await expect.element(menu).toBeVisible();
	expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(4);
	await expect
		.element(page.getByRole('menuitem', { name: 'Open' }))
		.toHaveAttribute('href', '/p/1');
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
