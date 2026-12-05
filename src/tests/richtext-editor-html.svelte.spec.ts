import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Editor } from '@tiptap/core';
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

	it('edits the source of a block as text, like a code block', async () => {
		const { container, editor, text } = await setup('<div>\nold\n</div>\n\nText');
		const block = container.querySelector<HTMLElement>('pre[data-html]')!;
		// Inside, after "old": typing and Enter edit only the block.
		editor().commands.focus(find(editor(), 'htmlBlock') + 1 + '<div>\nold'.length);
		await expect.poll(() => editor().view.hasFocus()).toBe(true);
		await userEvent.keyboard('er{Enter}new');
		await expect.poll(text).toBe('<div>\nolder\nnew\n</div>\n\nText');
		expect(block.textContent).toBe('<div>\nolder\nnew\n</div>');
		expect(block.querySelector('*')).toBeNull();
		// Backspace deletes characters, not the block.
		await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}');
		await expect.poll(text).toBe('<div>\nolder\n</div>\n\nText');
		// Undo brings the text back (typed quickly, one step).
		await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
		await expect.poll(text).toBe('<div>\nold\n</div>\n\nText');
	});

	it('edits a tag in a line and front matter as text', async () => {
		const { editor, text } = await setup('---\na: 1\n---\n\nA <b>b</b> c');
		// The page opens with the cursor after the front matter.
		await expect.poll(() => editor().state.selection.$from.parent.type.name).toBe('paragraph');
		// Inside the tag, before its ">".
		const tag = find(editor(), 'paragraph') + 1 + 'A <b'.length;
		editor().commands.focus(tag);
		await expect.poll(() => editor().view.hasFocus()).toBe(true);
		await userEvent.keyboard(' class="x"');
		await expect.poll(text).toBe('---\na: 1\n---\n\nA <b class="x">b</b> c');
		// After the tag: plain text, not part of it.
		const end = find(editor(), 'paragraph') + 1 + 'A <b class="x">'.length;
		editor().commands.setTextSelection(end);
		await userEvent.keyboard('!');
		await expect.poll(text).toBe('---\na: 1\n---\n\nA <b class="x">!b</b> c');
		// Front matter.
		editor().commands.setTextSelection(1 + '---\na: '.length + 1);
		await userEvent.keyboard('0');
		await expect.poll(text).toBe('---\na: 10\n---\n\nA <b class="x">!b</b> c');
	});

	it('pastes text into a tag in a line as it is', async () => {
		const { box, editor, text } = await setup('A <a href="https://old.example/">x</a> b');
		const start = find(editor(), 'paragraph') + 1 + 'A <a href="'.length;
		await focus(editor());
		editor().commands.setTextSelection({ from: start, to: start + 'https://old.example/'.length });
		const url = new DataTransfer();
		url.setData('text/plain', 'https://new.example/');
		paste(box.element() as HTMLElement, url);
		await expect.poll(text).toBe('A <a href="https://new.example/">x</a> b');
		// Markdown is text there too, a leading space included.
		editor().commands.setTextSelection(find(editor(), 'paragraph') + 1 + 'A <a'.length);
		const markdown = new DataTransfer();
		markdown.setData('text/plain', ' class="**big_red**"');
		paste(box.element() as HTMLElement, markdown);
		await expect.poll(text).toBe('A <a class="**big_red**" href="https://new.example/">x</a> b');
	});

	it('replaces a selection that covers them, as any text', async () => {
		const { editor, text } = await setup('One\n\n<div>x</div>\n\nA <br> b');
		editor().commands.focus();
		await expect.poll(() => editor().view.hasFocus()).toBe(true);
		await userEvent.keyboard('{ControlOrMeta>}a{/ControlOrMeta}X');
		await expect.poll(text).toBe('X');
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
		// Pasted into a block, text is text.
		editor().commands.setTextSelection(1 + '<div>'.length);
		const inside = new DataTransfer();
		inside.setData('text/plain', '**y**');
		paste(box.element() as HTMLElement, inside);
		await expect.poll(text).toMatch(/^<div>\*\*y\*\*x<\/div>/);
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
