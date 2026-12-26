import { page, userEvent } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ArticleEditor from '../lib/articles/ArticleEditor.svelte';

const menus = vi.hoisted(() => Promise.withResolvers<void>());
vi.mock('../lib/editor/article-menus.js', async (original) => {
	await menus.promise;
	return original<typeof import('../lib/editor/article-menus.js')>();
});

it('takes Enter out of Description while loading and follows focus into the ready body', async () => {
	const onchange = vi.fn();
	render(ArticleEditor, { description: 'Summary', text: 'First line', onchange });
	const description = page.getByRole('textbox', { name: 'Description' });
	await description.click();
	await userEvent.keyboard('{End}{Enter}');
	const waiting = document.activeElement;
	// The loading status is not a second editor. Early input must not edit the summary.
	await userEvent.keyboard('early');
	const data = new DataTransfer();
	data.setData('text/plain', '# A title\n\nBody');
	waiting?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
	menus.resolve();
	const body = page.getByRole('textbox', { name: 'Text' });
	await expect.element(body).toBeVisible();
	expect(waiting).not.toBe(description.element());
	expect(waiting?.getAttribute('role')).toBe('status');
	await expect.element(body).toHaveFocus();
	expect(onchange).not.toHaveBeenCalled();
	await userEvent.keyboard('A');
	await expect.element(body).toHaveTextContent('AFirst line');
	await expect.element(description).toHaveValue('Summary');
});
