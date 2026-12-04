import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';
import ArticleEditor from '../lib/articles/ArticleEditor.svelte';
import type { MarkdownFallback } from '../lib/richtext.js';
import '../routes/layout.css';

const KEEP = { keepHtml: true, keepFrontMatter: true, keepLineEndings: true };

async function setup(value: string, props: Record<string, unknown> = KEEP) {
	const onupdate = vi.fn();
	const onincomplete = vi.fn<(fallbacks: MarkdownFallback[]) => boolean>(() => false);
	let instance: Editor | null = null;
	const { container } = render(RichTextEditor, {
		label: 'Article',
		markdown: 'article',
		menus: true,
		value,
		onupdate,
		onincomplete,
		...props,
		get editor() {
			return instance;
		},
		set editor(next) {
			instance = next;
		}
	} as never);
	const box = page.getByRole('textbox', { name: 'Article' });
	await expect.element(box).toBeVisible();
	await expect.poll(() => instance).toBeTruthy();
	return {
		box,
		container,
		editor: () => instance!,
		onincomplete,
		text: () => onupdate.mock.calls.at(-1)?.[0].text
	};
}

/** Focuses the editor, which Tiptap does in the next frame. */
async function focus(editor: Editor, position?: 'end'): Promise<void> {
	editor.commands.focus(position);
	await expect.poll(() => editor.view.hasFocus()).toBe(true);
}

/** The position of the first node of a type. */
function find(editor: Editor, type: string): number {
	let found = -1;
	editor.state.doc.descendants((node, position) => {
		if (found < 0 && node.type.name === type) found = position;
	});
	return found;
}

function copy(box: HTMLElement): DataTransfer {
	const data = new DataTransfer();
	box.dispatchEvent(
		new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true })
	);
	return data;
}
function paste(box: HTMLElement, data: DataTransfer): void {
	box.dispatchEvent(
		new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
	);
}

const PAGE =
	'---\ntitle: Notes\n---\n\n# Setup\n<Note>\nRun **this** first.\n</Note>\n\nPress <kbd>Ctrl</kbd> and <img src=x onerror="window.hacked=1">.\n\n<!-- todo -->';

describe('HTML and front matter in the editor', () => {
	it('shows them as source, inserts nothing as HTML, and edits the rest without asking', async () => {
		const { container, editor, onincomplete, text } = await setup(PAGE);
		const block = container.querySelector<HTMLElement>('pre[data-html]')!;
		expect(block.textContent).toBe('<Note>\nRun **this** first.\n</Note>');
		expect(block.contentEditable).toBe('false');
		const chips = [...container.querySelectorAll<HTMLElement>('code[data-html]')];
		expect(chips.map((chip) => chip.textContent)).toEqual([
			'<kbd>',
			'</kbd>',
			'<img src=x onerror="window.hacked=1">'
		]);
		expect(container.querySelector('pre[data-front-matter]')?.textContent).toBe(
			'---\ntitle: Notes\n---'
		);
		expect(container.querySelector('kbd, img, note')).toBeNull();
		expect((window as { hacked?: number }).hacked).toBeUndefined();
		expect(onincomplete).not.toHaveBeenCalled();
		await focus(editor(), 'end');
		await userEvent.keyboard('{Enter}Done.');
		await expect.poll(text).toBe(`${PAGE}\n\nDone.`);
	});

	it('writes a CRLF page back with CRLF', async () => {
		const crlf = 'One\r\n<div>x</div>\r\n\r\nTwo';
		const { editor, onincomplete, text } = await setup(crlf);
		expect(onincomplete).not.toHaveBeenCalled();
		await focus(editor(), 'end');
		await userEvent.keyboard('!');
		await expect.poll(text).toBe('One\r\n<div>x</div>\r\n\r\nTwo!');
	});

	it('edits the source of a block in a dialog, and removes it', async () => {
		const { container, editor, text } = await setup('<div>\nold\n</div>\n\nText');
		container.querySelector<HTMLElement>('pre[data-html]')!.click();
		const field = page.getByRole('textbox', { name: 'HTML' });
		await expect.element(field).toHaveValue('<div>\nold\n</div>');
		await field.fill('<section>\nnew\n</section>');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect.poll(text).toBe('<section>\nnew\n</section>\n\nText');
		// Enter on the selected block opens it again.
		editor().commands.setNodeSelection(find(editor(), 'htmlBlock'));
		await focus(editor());
		await userEvent.keyboard('{Enter}');
		await expect.element(field).toHaveValue('<section>\nnew\n</section>');
		await page.getByRole('button', { name: 'Remove' }).click();
		await expect.poll(text).toBe('Text');
	});

	it('edits a chip and front matter in the same dialog', async () => {
		const { container, text } = await setup('---\na: 1\n---\n\nA <b>b</b> c');
		container.querySelector<HTMLElement>('code[data-html]')!.click();
		const html = page.getByRole('textbox', { name: 'HTML' });
		await expect.element(html).toHaveValue('<b>');
		await html.fill('<strong>');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect.poll(text).toBe('---\na: 1\n---\n\nA <strong>b</b> c');
		container.querySelector<HTMLElement>('pre[data-front-matter]')!.click();
		const front = page.getByRole('textbox', { name: 'Front matter' });
		await expect.element(front).toHaveValue('---\na: 1\n---');
		await front.fill('---\na: 2\n---');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect.poll(text).toBe('---\na: 2\n---\n\nA <strong>b</b> c');
	});

	it('deletes a selected block and chip like other atoms', async () => {
		const { editor, text } = await setup('One\n\n<div>x</div>\n\nA <br> b');
		await focus(editor());
		editor().commands.setNodeSelection(find(editor(), 'htmlBlock'));
		await userEvent.keyboard('{Backspace}');
		await expect.poll(text).toBe('One\n\nA <br> b');
		editor().commands.setNodeSelection(find(editor(), 'htmlInline'));
		await userEvent.keyboard('{Delete}');
		await expect.poll(text).toBe('One\n\nA  b');
	});

	it('copies and pastes them as their source', async () => {
		const { box, editor, text } = await setup('<div>x</div>\n\nA <br> b');
		await focus(editor());
		editor().commands.selectAll();
		const data = copy(box.element() as HTMLElement);
		expect(data.getData('text/plain')).toBe('<div>x</div>\n\nA <br> b');
		editor().commands.setTextSelection(editor().state.doc.content.size - 1);
		paste(box.element() as HTMLElement, data);
		await expect.poll(text).toBe('<div>x</div>\n\nA <br> b\n\n<div>x</div>\n\nA <br> b');
		// A selected chip alone.
		editor().commands.setNodeSelection(find(editor(), 'htmlInline'));
		expect(copy(box.element() as HTMLElement).getData('text/plain')).toBe('<br>');
		// A selected block alone.
		editor().commands.setNodeSelection(find(editor(), 'htmlBlock'));
		expect(editor().state.selection).toBeInstanceOf(NodeSelection);
		expect(copy(box.element() as HTMLElement).getData('text/plain')).toBe('<div>x</div>');
	});

	it('pastes front matter elsewhere as a code block', async () => {
		const { box, editor, text } = await setup('Text');
		await focus(editor());
		editor().commands.setTextSelection(editor().state.doc.content.size - 1);
		const data = new DataTransfer();
		data.setData('text/plain', '---\na: 1\n---\n\nMore');
		paste(box.element() as HTMLElement, data);
		await expect.poll(text).toBe('Text\n\n```\n---\na: 1\n---\n```\n\nMore');
	});

	it('replaces front matter when everything is selected and a page is pasted', async () => {
		const { box, editor, text } = await setup('---\na: 1\n---\n\nOld');
		await focus(editor());
		editor().commands.selectAll();
		const data = new DataTransfer();
		data.setData('text/plain', '---\nb: 2\n---\n\nNew');
		paste(box.element() as HTMLElement, data);
		await expect.poll(text).toBe('---\nb: 2\n---\n\nNew');
	});

	it('keeps HTML in a line on one line when its source is edited', async () => {
		const { container, text } = await setup('# A <b>b</b>');
		container.querySelector<HTMLElement>('code[data-html]')!.click();
		const field = page.getByRole('textbox', { name: 'HTML' });
		await field.fill('<b\n\nclass="x">');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect.poll(text).toBe('# A <b class="x">b</b>');
	});

	it('changes nothing without the options', async () => {
		const { onincomplete, container } = await setup('<div>x</div>\n\nA <b>b</b>', {});
		expect(container.querySelector('[data-html]')).toBeNull();
		expect(onincomplete).toHaveBeenCalledWith([
			{ reason: 'html', offset: 0 },
			{ reason: 'html', offset: 16 },
			{ reason: 'html', offset: 20 }
		]);
	});
});

describe('ArticleEditor', () => {
	it('keeps pasted front matter with keepFrontMatter, and takes the title from it without', async () => {
		const pasted = '---\ntitle: Hello\ntags: [a, b]\n---\n\nBody';
		for (const keepFrontMatter of [true, false]) {
			let text = '';
			const { unmount } = render(ArticleEditor, {
				keepFrontMatter,
				get text() {
					return text;
				},
				set text(next) {
					text = next;
				}
			} as never);
			const box = page.getByRole('textbox', { name: 'Text' });
			await expect.element(box).toBeVisible();
			const data = new DataTransfer();
			data.setData('text/plain', pasted);
			box
				.element()
				.dispatchEvent(
					new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
				);
			await expect.poll(() => text).toBe(keepFrontMatter ? pasted : 'Body');
			if (!keepFrontMatter)
				await expect.element(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Hello');
			unmount();
		}
	});
});
