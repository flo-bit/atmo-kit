import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RichTextEditor from '../lib/components/RichTextEditor.svelte';
import type { CodeLanguage } from '../lib/richtext/code-languages.js';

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
		await expect.poll(() => spans('.hljs-keyword')).toEqual(['const']);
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
		await editor.click();
		await userEvent.keyboard('{Control>}{End}{/Control}\nreturn a;');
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

	it('copies the code', async () => {
		const writeText = vi.fn(async () => {});
		vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
		await setup('```js\nlet a = 1;\n```');
		await page.getByRole('button', { name: 'Copy code' }).click();
		expect(writeText).toHaveBeenCalledWith('let a = 1;');
		await expect.element(page.getByRole('button', { name: 'Copied' })).toBeVisible();
	});

	it('highlights a long block, and a keystroke in it stays fast', async () => {
		const line = 'const value = compute("text", 42); // comment';
		const value = `\`\`\`js\n${Array.from({ length: 400 }, () => line).join('\n')}\n\`\`\``;
		const { editor } = await setup(value);
		await expect.poll(() => spans('.hljs-keyword').length).toBe(400);
		await editor.click();
		const start = performance.now();
		await userEvent.keyboard('x');
		expect(performance.now() - start).toBeLessThan(500);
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
