import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Editor } from '@tiptap/core';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';
import ArticleEditor from '../lib/articles/ArticleEditor.svelte';
import type { MarkdownFallback } from '../lib/richtext.js';
import type { LinkTargets } from '../lib/richtext/link-targets.js';
import '../routes/layout.css';

async function setup(
	value: string,
	props: { linkTargets?: LinkTargets; onincomplete?: (f: MarkdownFallback[]) => boolean } = {}
) {
	const onupdate = vi.fn();
	let instance: Editor | null = null;
	render(RichTextEditor, {
		label: 'Article',
		markdown: 'article',
		menus: true,
		value,
		onupdate,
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
		editor: () => instance!,
		onupdate,
		text: () => onupdate.mock.calls.at(-1)?.[0].text
	};
}

async function typeAtEnd(text: string) {
	await userEvent.keyboard(`{Control>}{End}{/Control}${text}`);
}

describe('code inside links and formatting while editing', () => {
	it('shows them nested and writes them back unchanged', async () => {
		const value = 'See [**`run`**](https://example.com/) and *`x`* and **$y$**.';
		const { box, text } = await setup(value);
		const link = page.getByRole('link', { name: 'run' });
		await expect.element(link).toHaveAttribute('href', 'https://example.com/');
		expect(link.element().querySelector('strong > code')?.textContent).toBe('run');
		expect(box.element().querySelector('em > code')?.textContent).toBe('x');
		await box.click();
		await typeAtEnd(' Done');
		await expect.poll(text).toBe(`${value} Done`);
	});

	it('makes code of bold text and keeps it bold', async () => {
		const { box, editor, text } = await setup('**word**');
		await box.click();
		editor().chain().selectAll().toggleCode().run();
		await expect.poll(text).toBe('**`word`**');
	});
});

describe('relative links while editing', () => {
	it('keeps them without an href, and resolves them with the app', async () => {
		const plain = await setup('Read [the docs](/docs) and [more](other.md#a).');
		await expect.element(plain.box).toHaveTextContent('Read the docs and more.');
		const shown = plain.box.element().querySelector('a[data-link-target="/docs"]');
		expect(shown?.hasAttribute('href')).toBe(false);
		// Not styled as a link that leads somewhere: the text's colour, a dotted underline.
		const style = getComputedStyle(shown!);
		expect(style.color).toBe(getComputedStyle(plain.box.element()).color);
		expect(style.textDecorationStyle).toBe('dotted');
		await plain.box.click();
		await typeAtEnd('!');
		await expect.poll(plain.text).toBe('Read [the docs](/docs) and [more](other.md#a).!');
	});

	it('gets what the app resolves, never anything unsafe', async () => {
		const { box } = await setup('[a](/docs) [b](other.md) [c](//evil.example)', {
			linkTargets: {
				relative: (url) => (url === 'other.md' ? 'javascript:alert(1)' : url)
			}
		});
		await expect.element(page.getByRole('link', { name: 'a' })).toHaveAttribute('href', '/docs');
		const links = [...box.element().querySelectorAll('a')];
		// `//evil.example` is no relative link: it is text.
		expect(links.map((link) => link.getAttribute('href'))).toEqual(['/docs', null]);
		await expect.element(box).toHaveTextContent('a b c');
		expect(links.every((link) => !link.hasAttribute('target'))).toBe(true);
	});

	it('are made by typing Markdown with a path', async () => {
		const { box, text } = await setup('');
		await box.click();
		await userEvent.keyboard('See [[docs](/docs) or [[note](see)');
		await expect.poll(text).toBe('See [docs](/docs) or \\[note](see)');
	});
});

describe('onincomplete', () => {
	it('is not asked about a text the editor keeps', async () => {
		const onincomplete = vi.fn(() => false);
		const { box, text } = await setup('**`x`** [a](/b)', { onincomplete });
		await box.click();
		await typeAtEnd('!');
		await expect.poll(text).toBe('**`x`** [a](/b)!');
		expect(onincomplete).not.toHaveBeenCalled();
	});

	it('locks the editor and writes nothing when the app declines', async () => {
		const onincomplete = vi.fn<(fallbacks: MarkdownFallback[]) => boolean>(() => false);
		const value = 'A [link](https://example.com "with a title") and <b>html</b>.';
		const { box, onupdate } = await setup(value, { onincomplete });
		expect(onincomplete).toHaveBeenCalledOnce();
		expect(onincomplete.mock.calls[0][0].map((fallback) => fallback.reason)).toEqual([
			'linkTitle',
			'html',
			'html'
		]);
		await expect.element(box).toHaveAttribute('contenteditable', 'false');
		await expect.element(box).toHaveAttribute('aria-disabled', 'true');
		expect(onupdate).not.toHaveBeenCalled();
	});

	it('is asked when the Markdown the editor writes would not read back the same', async () => {
		// Kept by the editor's mapping, but the code block in the item is written so that it no
		// longer reads as one: a loss in writing, not in the mapping.
		const onincomplete = vi.fn<(fallbacks: MarkdownFallback[]) => boolean>(() => false);
		await setup(`-     ${' '.repeat(40)}*`, { onincomplete });
		expect(onincomplete).toHaveBeenCalledWith([{ reason: 'editor' }]);
	});

	it('stores no images while it writes nothing', async () => {
		const upload = vi.fn(async () => 'https://example.com/a.png');
		const onchange = vi.fn();
		const { container } = render(ArticleEditor, {
			text: '<b>x</b>',
			images: { upload },
			onchange,
			onincomplete: () => false
		});
		const box = page.getByRole('textbox', { name: 'Text' });
		await expect.element(box).toHaveAttribute('contenteditable', 'false');
		await expect.element(page.getByRole('button', { name: 'Add image' })).toBeDisabled();
		// The picker's own input, as a file chosen before the text was refused would reach it.
		const input = container.querySelector<HTMLInputElement>('input[type=file][multiple]')!;
		const files = new DataTransfer();
		files.items.add(new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }));
		input.files = files.files;
		input.dispatchEvent(new Event('change', { bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(upload).not.toHaveBeenCalled();
		expect(box.element().querySelector('[data-image]')).toBeNull();
		expect(onchange).not.toHaveBeenCalled();
	});

	it('edits it anyway when the app says so', async () => {
		const { box, text } = await setup('<b>x</b>', { onincomplete: () => true });
		await box.click();
		await typeAtEnd('!');
		await expect.poll(text).toBe('\\<b>x\\</b>!');
	});

	it('still checks what the editor writes when the app edits a fallback anyway', async () => {
		// The app accepts the HTML shown as text, but the editor would also lose the code block in
		// the item: that is asked about on its own, and declined.
		const onincomplete = vi.fn<(fallbacks: MarkdownFallback[]) => boolean>(
			(fallbacks) => fallbacks[0].reason !== 'editor'
		);
		const { box, onupdate } = await setup(`<b>x</b>\n\n-     ${' '.repeat(40)}*`, {
			onincomplete
		});
		expect(onincomplete.mock.calls.map(([fallbacks]) => fallbacks.map((f) => f.reason))).toEqual([
			['html', 'html'],
			['editor']
		]);
		await expect.element(box).toHaveAttribute('contenteditable', 'false');
		expect(onupdate).not.toHaveBeenCalled();
	});

	it('asks again for a new value, and when an edit goes past the limits', async () => {
		const onincomplete = vi.fn<(fallbacks: MarkdownFallback[]) => boolean>(() => false);
		const { box, text } = await setup('x'.repeat(199_999), { onincomplete });
		await box.click();
		await typeAtEnd('ab');
		// The first character fits and is written; the second takes it past the limit.
		await expect.poll(() => text()?.length).toBe(200_001);
		expect(onincomplete).toHaveBeenCalledWith([{ reason: 'length', offset: 0 }]);
		await expect.element(box).toHaveAttribute('contenteditable', 'false');
	});
});

describe('copying', () => {
	it('writes the selection as Markdown, which pastes back the same', async () => {
		const { box, editor, text } = await setup(
			'A **bold** [link](/docs) and `code`.\n\n- one\n- two'
		);
		await box.click();
		editor().commands.selectAll();
		const data = new DataTransfer();
		box
			.element()
			.dispatchEvent(
				new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true })
			);
		expect(data.getData('text/plain')).toBe('A **bold** [link](/docs) and `code`.\n\n- one\n- two');
		editor().commands.setContent('<p></p>');
		box
			.element()
			.dispatchEvent(
				new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
			);
		await expect.poll(text).toBe('A **bold** [link](/docs) and `code`.\n\n- one\n- two');
	});

	it.each([
		['a list item', '- one **word** two\n- three'],
		['a table cell', '| one **word** two | x |\n| --- | --- |\n| a | b |'],
		['a quote', '> one **word** two'],
		['a task', '- [ ] one **word** two'],
		['a callout', '> [!NOTE]\n> one **word** two']
	])('copies part of %s as its text, which pastes as text', async (_, value) => {
		const { box, editor, text } = await setup(`${value}\n\nend`);
		await box.click();
		let start = 0;
		editor().state.doc.descendants((node, position) => {
			if (!start && node.isText && node.text?.includes('one')) start = position;
		});
		editor().commands.setTextSelection({ from: start + 4, to: start + 8 });
		const data = new DataTransfer();
		box
			.element()
			.dispatchEvent(
				new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true })
			);
		expect(data.getData('text/plain')).toBe('**word**');
		// Pasted at the end, it joins the last line.
		editor().commands.setTextSelection(editor().state.doc.content.size - 1);
		box
			.element()
			.dispatchEvent(
				new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
			);
		await expect.poll(text).toMatch(/\n\nend\*\*word\*\*$/);
	});

	it('copies across blocks as the blocks they are', async () => {
		const { box, editor } = await setup('- one\n- two\n\nend');
		await box.click();
		let from = 0;
		let to = 0;
		editor().state.doc.descendants((node, position) => {
			if (node.isText && node.text === 'one') from = position;
			if (node.isText && node.text === 'two') to = position + 3;
		});
		editor().commands.setTextSelection({ from, to });
		const data = new DataTransfer();
		box
			.element()
			.dispatchEvent(
				new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true })
			);
		expect(data.getData('text/plain')).toBe('- one\n- two');
	});

	it('copies part of a line, and code inside a code block, as it is', async () => {
		const { box, editor } = await setup('Some **bold** text\n\n```\na *b*\n```');
		await box.click();
		const copy = () => {
			const data = new DataTransfer();
			box
				.element()
				.dispatchEvent(
					new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true })
				);
			return data.getData('text/plain');
		};
		editor().commands.setTextSelection({ from: 6, to: 10 });
		expect(copy()).toBe('**bold**');
		let start = 0;
		editor().state.doc.descendants((node, position) => {
			if (node.type.name === 'codeBlock') start = position + 1;
		});
		editor().commands.setTextSelection({ from: start, to: start + 5 });
		expect(copy()).toBe('a *b*');
	});
});
