import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { FileText, Star } from '@sketchyicons/svelte';
import type { Editor } from '@tiptap/core';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';
import type { EditorCommand } from '../lib/index.js';
import { articleEditorClass } from '../lib/articles.js';
import '../routes/layout.css';

afterEach(() => vi.restoreAllMocks());

async function setup(commands: EditorCommand[], value = '', className?: string) {
	const onupdate = vi.fn();
	render(RichTextEditor, {
		label: 'Article',
		markdown: 'article',
		menus: true,
		value,
		commands,
		onupdate,
		class: className
	});
	const editor = page.getByRole('textbox', { name: 'Article' });
	await expect.element(editor).toBeVisible();
	return { editor, text: () => onupdate.mock.calls.at(-1)?.[0].text };
}

/** "Page": creates a page somewhere, then links to it where the slash was typed. */
const pageCommand = (created: Promise<string>): EditorCommand => ({
	id: 'page',
	label: 'Page',
	icon: FileText,
	keywords: 'subpage note link',
	run: async (editor: Editor) => {
		const url = await created;
		if (editor.isDestroyed) return;
		editor
			.chain()
			.focus()
			.insertContent({
				type: 'text',
				text: 'New page',
				marks: [{ type: 'link', attrs: { href: url } }]
			})
			.run();
	}
});

describe('app commands', () => {
	it('are found in the slash menu after the kit’s, and may be async', async () => {
		let resolve!: (url: string) => void;
		const created = new Promise<string>((done) => (resolve = done));
		const { editor, text } = await setup([pageCommand(created)]);
		await editor.click();
		await userEvent.keyboard('See /');
		const menu = page.getByRole('listbox', { name: 'Commands' });
		await expect.element(menu.getByRole('option', { name: 'Page' })).toBeVisible();
		const labels = menu
			.getByRole('option')
			.elements()
			.map((option) => option.textContent?.trim());
		expect(labels.at(-1)).toBe('Page');
		// By label, keyword or id.
		await userEvent.keyboard('subp');
		await expect.element(menu.getByRole('option')).toHaveTextContent('Page');
		await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}page');
		await expect.element(menu.getByRole('option').first()).toHaveTextContent('Page');
		await userEvent.keyboard('{Enter}');
		await expect.element(menu).not.toBeInTheDocument();
		resolve('/docs/new');
		await expect.poll(text).toBe('See [New page](/docs/new)');
	});

	it('are offered only where `available` says, and never break the menu', async () => {
		const run = vi.fn();
		const { editor } = await setup([
			{ id: 'star', label: 'Star', icon: Star, run, available: () => false },
			{
				id: 'broken',
				label: 'Broken',
				icon: Star,
				run,
				available: () => {
					throw new Error('no');
				}
			}
		]);
		await editor.click();
		await userEvent.keyboard('/');
		const menu = page.getByRole('listbox', { name: 'Commands' });
		await expect.element(menu.getByRole('option', { name: 'Heading 1' })).toBeVisible();
		expect(menu.getByRole('option', { name: 'Star' }).elements()).toHaveLength(0);
		expect(menu.getByRole('option', { name: 'Broken' }).elements()).toHaveLength(0);
	});

	it('are offered in a table when `available` says so, and dedupe ids', async () => {
		const run = vi.fn();
		const { editor } = await setup(
			[
				{ id: 'cell', label: 'Cell thing', icon: Star, run, available: () => true },
				{ id: 'cell', label: 'Cell twin', icon: Star, run },
				{ id: 'outside', label: 'Outside thing', icon: Star, run }
			],
			'| a | b |\n| --- | --- |\n| 1 | 2 |'
		);
		await expect.element(editor).toBeVisible();
		await page.getByRole('cell', { name: '1' }).click();
		await userEvent.keyboard('{End} /');
		const menu = page.getByRole('listbox', { name: 'Commands' });
		await expect.element(menu.getByRole('option', { name: 'Cell thing' })).toBeVisible();
		expect(menu.getByRole('option', { name: 'Cell twin' }).elements()).toHaveLength(0);
		expect(menu.getByRole('option', { name: 'Outside thing' }).elements()).toHaveLength(0);
	});

	it('report their errors instead of throwing into the editor', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { editor } = await setup([
			{
				id: 'throws',
				label: 'Throws',
				icon: Star,
				run: () => {
					throw new Error('sync');
				}
			},
			{
				id: 'rejects',
				label: 'Rejects',
				icon: Star,
				run: async () => Promise.reject(new Error('async'))
			}
		]);
		await editor.click();
		await userEvent.keyboard('/throws{Enter}/rejects{Enter}');
		await expect.poll(() => error.mock.calls.length).toBe(2);
		await expect.element(editor).toBeVisible();
	});

	it('are in the touch toolbar', async () => {
		const real = window.matchMedia.bind(window);
		vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
			const list = real(query);
			if (query !== '(pointer: coarse)') return list;
			return {
				matches: true,
				media: query,
				onchange: null,
				addEventListener: () => {},
				removeEventListener: () => {},
				addListener: () => {},
				removeListener: () => {},
				dispatchEvent: () => false
			} as MediaQueryList;
		});
		const run = vi.fn();
		const { editor } = await setup([{ id: 'star', label: 'Star', icon: Star, run }], 'Text');
		await editor.click();
		const toolbar = page.getByRole('toolbar', { name: 'Formatting' });
		await toolbar.getByRole('button', { name: 'Star' }).click();
		expect(run).toHaveBeenCalledOnce();
	});
});

describe('task lists', () => {
	it('are spaced like other lists in the editor', async () => {
		const { editor } = await setup(
			[],
			'- one\n- two\n- three\n\n* [ ] one\n* [ ] two\n* [ ] three\n\nend',
			articleEditorClass
		);
		await expect.element(editor).toBeVisible();
		const steps = [...editor.element().querySelectorAll('ul')].map((list) => {
			const [a, b] = [...list.children].map((item) => item.getBoundingClientRect());
			return Math.round(b.top - a.top);
		});
		expect(steps).toHaveLength(2);
		expect(steps[1]).toBe(steps[0]);
	});
});
