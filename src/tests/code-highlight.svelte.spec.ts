import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';
import type { CodeLanguage } from '../lib/richtext/code-languages.js';
import { placeCaret } from './editor-helpers.js';

vi.mock(import('../lib/editor/highlight.js'), { spy: true });

const spans = (selector: string) =>
	Array.from(document.querySelectorAll(`[data-code-block] ${selector}`)).map(
		(element) => element.textContent
	);

async function setup(value: string, props: Record<string, unknown> = {}) {
	const onupdate = vi.fn();
	render(RichTextEditor, { label: 'Article', markdown: 'article', value, onupdate, ...props });
	const editor = page.getByRole('textbox', { name: 'Article' });
	await expect.element(editor).toBeVisible();
	return { editor, text: () => onupdate.mock.calls.at(-1)?.[0].text };
}

describe('code highlighting in the article editor', () => {
	it('highlights a block in its language, with the class names of the reading view', async () => {
		await setup('```js\nconst a = "hi"; // note\n```');
		// The first test loads the highlighter and a language cold: 2-3.5 s on a slow CI runner.
		await expect.poll(() => spans('.hljs-keyword'), { timeout: 5_000 }).toEqual(['const']);
		expect(spans('.hljs-string')).toEqual(['"hi"']);
		expect(spans('.hljs-comment')).toEqual(['// note']);
		// Styled by the theme's `.article-code`, as `ArticleCodeBlock` is (checked end to end).
		expect(document.querySelector('[data-code-block] code')?.classList).toContain('article-code');
	});

	it('detects the language of a block that names none, and leaves plain text alone', async () => {
		await setup(
			'```\ndef greet(name):\n    return f"hi {name}"\n```\n\n```text\nconst a = 1;\n```'
		);
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['def', 'return']);
		const [, plain] = document.querySelectorAll('[data-code-block] code');
		expect(plain.querySelector('[class*=hljs]')).toBeNull();
	});

	it('highlights again what is typed, and keeps the fence on save', async () => {
		const { editor, text } = await setup('```ts\nlet a = 1;\n```');
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['let']);
		await placeCaret(editor, 'let a = 1;');
		await userEvent.keyboard('\nreturn a;');
		await expect.poll(text).toBe('```ts\nlet a = 1;\nreturn a;\n```');
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['let', 'return']);
	});

	it('chooses a language from the menu, and keeps math and unknown names', async () => {
		const { text } = await setup('```\nx = 1\n```\n\n$$\nx^2\n$$\n\n```zig\nconst x = 1;\n```');
		const [code, math, zig] = page.getByRole('combobox', { name: 'Language' }).all();
		await expect.element(code).toHaveValue('');
		await expect.element(math).toHaveValue('math');
		await expect.element(zig).toHaveValue('zig');
		await code.selectOptions('python');
		await expect
			.poll(text)
			.toBe('```python\nx = 1\n```\n\n$$\nx^2\n$$\n\n```zig\nconst x = 1;\n```');
		// A formula is never highlighted.
		expect(
			document.querySelectorAll('[data-code-block]')[1].querySelector('[class*=hljs]')
		).toBeNull();
	});

	it('keeps the rest of the info string when the language changes', async () => {
		const { text } = await setup('```ts tab="TypeScript" {1}\nlet a = 1;\n```');
		const menu = page.getByRole('combobox', { name: 'Language' });
		await expect.element(menu).toHaveValue('typescript');
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['let']);
		await menu.selectOptions('javascript');
		await expect.poll(text).toBe('```javascript tab="TypeScript" {1}\nlet a = 1;\n```');
		// Without a language it cannot be written, and comes back with one.
		await menu.selectOptions('');
		await expect.poll(text).toBe('```\nlet a = 1;\n```');
		await menu.selectOptions('python');
		await expect.poll(text).toBe('```python tab="TypeScript" {1}\nlet a = 1;\n```');
	});

	it('keeps the rest of the info string in plain Markdown too', async () => {
		const onupdate = vi.fn();
		render(RichTextEditor, {
			label: 'Note',
			markdown: true,
			value: '```js title="a.js"\nx\n```',
			onupdate
		});
		const editor = page.getByRole('textbox', { name: 'Note' });
		await expect.element(editor).toBeVisible();
		await placeCaret(editor, 'x');
		await userEvent.keyboard('y');
		await expect
			.poll(() => onupdate.mock.calls.at(-1)?.[0].text)
			.toBe('```js title="a.js"\nxy\n```');
	});

	it('copies the code', async () => {
		const writeText = vi.fn(async () => {});
		vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
		await setup('```js\nlet a = 1;\n```');
		await page.getByRole('button', { name: 'Copy code' }).click();
		expect(writeText).toHaveBeenCalledWith('let a = 1;');
		await expect.element(page.getByRole('button', { name: 'Copied' })).toBeVisible();
	});

	it('highlights a long block once per keystroke and reuses untouched spans', async () => {
		const line = 'const value = compute("text", 42); // comment';
		const value = `\`\`\`js\n${Array.from({ length: 400 }, () => line).join('\n')}\n\`\`\``;
		const { editor, text } = await setup(value);
		await expect.poll(() => spans('.hljs-keyword').length).toBe(400);
		await placeCaret(editor, 'const');
		// Bound the work, not the time Playwright takes to send a key on a busy runner.
		const { highlight } = await import('../lib/editor/highlight.js');
		vi.mocked(highlight).mockClear();
		const [, ...untouched] = document.querySelectorAll('[data-code-block] .hljs-keyword');
		await userEvent.keyboard('x');
		await expect.poll(text).toBe(value.replace('const', 'constx'));
		expect(highlight).toHaveBeenCalledTimes(1);
		expect(spans('.hljs-keyword')).toHaveLength(399);
		expect(untouched.every((span) => span.isConnected)).toBe(true);
	});

	it('loads only what a block needs, and takes an app’s languages', async () => {
		const load = vi.fn(async () => ({
			default: () => ({ name: 'Tiny', contains: [{ className: 'keyword', begin: /\bfoo\b/ }] })
		}));
		const tiny: CodeLanguage = { name: 'tiny', label: 'Tiny', aliases: ['tn'], load };
		await setup('Some text.', { codeLanguages: [tiny] });
		expect(load).not.toHaveBeenCalled();
		const { text } = await setup('```tn\nfoo bar\n```', { codeLanguages: [tiny] });
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['foo']);
		expect(load).toHaveBeenCalledTimes(1);
		// Loading and highlighting are no edit.
		expect(text()).toBeUndefined();
	});

	it('is no edit when highlighting is off either', async () => {
		const { text } = await setup('```tn\nfoo bar\n```', { highlightCode: false });
		await expect.element(page.getByRole('combobox', { name: 'Language' })).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(text()).toBeUndefined();
	});

	it('can be turned off', async () => {
		await setup('```js\nconst a = 1;\n```', { highlightCode: false });
		await expect.element(page.getByRole('combobox', { name: 'Language' })).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(spans('[class*=hljs]')).toEqual([]);
	});
});

describe('code blocks, edge cases', () => {
	async function withEditor(props: Record<string, unknown>) {
		const onupdate = vi.fn();
		let instance: import('@tiptap/core').Editor | null = null;
		const rendered = render(RichTextEditor, {
			label: 'Article',
			markdown: 'article',
			onupdate,
			...props,
			get editor() {
				return instance;
			},
			set editor(next) {
				instance = next;
			}
		} as never);
		await expect.poll(() => instance).toBeTruthy();
		return { editor: () => instance!, rendered };
	}

	it('writes a fence name into HTML only when it is a plain name', async () => {
		const { editor } = await withEditor({
			value: '```ts\na\n```\n\n```x" onmouseover="alert(1)\nb\n```'
		});
		const html = editor().getHTML();
		expect(html).toContain('<code class="language-ts">');
		// Escaped either way; but the author's text is no class name.
		const classes = [...html.matchAll(/class="([^"]*)"/g)].map(([, value]) => value);
		expect(classes).toEqual(['language-ts']);
	});

	it('highlights with the grammars that loaded, and does not retry a failed one on every keystroke', async () => {
		const broken = vi.fn(async () => {
			throw new Error('offline');
		});
		const tiny = vi.fn(async () => ({
			default: () => ({ name: 'Tiny', contains: [{ className: 'keyword', begin: /\bfoo\b/ }] })
		}));
		const { editor } = await withEditor({
			value: '```\nfoo bar\n```\n\n```broken\nfoo\n```',
			codeLanguages: [
				{ name: 'tiny', label: 'Tiny', auto: true, load: tiny },
				{ name: 'broken', label: 'Broken', auto: true, load: broken }
			]
		});
		// Auto uses what loaded, though one of its languages failed.
		await expect.poll(() => spans('.hljs-keyword')).toContain('foo');
		const calls = broken.mock.calls.length;
		let refreshes = 0;
		const dispatch = editor().view.dispatch.bind(editor().view);
		editor().view.dispatch = (tr) => {
			if (tr.getMeta('preventUpdate') && !tr.docChanged) refreshes++;
			dispatch(tr);
		};
		// Typing in the explicit block, then in the Auto one: no new tries, no extra refreshes.
		editor().commands.focus('end');
		await userEvent.keyboard('xyz');
		editor().commands.focus(4);
		await userEvent.keyboard('xyz');
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(broken.mock.calls.length).toBe(calls);
		expect(refreshes).toBe(0);
		// Back online: tried again.
		window.dispatchEvent(new Event('online'));
		await expect.poll(() => broken.mock.calls.length).toBeGreaterThan(calls);
	});

	it('waits for an input method to finish before highlighting what loaded', async () => {
		let release!: () => void;
		const gate = new Promise<void>((resolve) => (release = resolve));
		const load = vi.fn(async () => {
			await gate;
			return {
				default: () => ({ name: 'Slow', contains: [{ className: 'keyword', begin: /\bfoo\b/ }] })
			};
		});
		const { editor } = await withEditor({
			value: '```slow\nfoo\n```',
			codeLanguages: [{ name: 'slow', label: 'Slow', load }]
		});
		await expect.poll(() => load.mock.calls.length).toBe(1);
		const view = editor().view;
		Object.defineProperty(view, 'composing', { value: true, configurable: true });
		release();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(spans('.hljs-keyword')).toEqual([]);
		Object.defineProperty(view, 'composing', { value: false, configurable: true });
		view.dom.dispatchEvent(new CompositionEvent('compositionend'));
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['foo']);
	});

	it('keeps the menu of an unknown language, and follows the editor being disabled', async () => {
		const { editor, rendered } = await withEditor({ value: '```zig\nconst\n```' });
		const select = page.getByRole('combobox', { name: 'Language' });
		await expect.element(select).toHaveValue('zig');
		const option = select.element().querySelector('[data-custom]');
		editor().commands.focus('end');
		await userEvent.keyboard('abc');
		// The same option, not one made anew on every keystroke.
		expect(select.element().querySelector('[data-custom]')).toBe(option);
		await rendered.rerender({ disabled: true });
		await expect.element(select).toBeDisabled();
		await rendered.rerender({ disabled: false });
		await expect.element(select).toBeEnabled();
	});
});
