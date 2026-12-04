import { describe, expect, it } from 'vitest';
import { parseMarkdown, richTextToMarkdown, sameRichText } from '../lib/richtext.js';
import type { RichTextDocument } from '../lib/richtext.js';
import { documentToEditor, editorToDocument } from '../lib/editor/document.js';

const kept = [
	'```ts tab="TypeScript" tab-group="language"\nconst a = 1;\n```',
	'```js title="a.js" {1,3}\nx\n```',
	'```js  title="a.js"\tline\nx\n```',
	'```js t\\*x &amp; y\nx\n```',
	'~~~js a`b\nx\n~~~',
	'> ```sh title="install"\n> pnpm i\n> ```',
	'- item\n\n  ```py {2}\n  a\n  b\n  ```'
];

describe("a code fence's info string", () => {
	it.each(kept)('is kept whole and written back exactly: %j', (text) => {
		const document = parseMarkdown(text, { article: true });
		expect(document.complete).toBeUndefined();
		expect(document.fallbacks).toBeUndefined();
		expect(richTextToMarkdown(document, { article: true })).toBe(text);
		// Through the editor too.
		const edited = editorToDocument(documentToEditor(document));
		expect(sameRichText(document, edited)).toBe(true);
		expect(richTextToMarkdown(edited, { article: true })).toBe(text);
	});

	it('splits into the language and the rest', () => {
		expect(
			parseMarkdown('```ts tab="TypeScript" tab-group="language"\nx\n```', { article: true })
				.children[0]
		).toEqual({
			type: 'codeBlock',
			value: 'x',
			lang: 'ts',
			meta: 'tab="TypeScript" tab-group="language"'
		});
		expect(parseMarkdown('```js\nx\n```').children[0]).toEqual({
			type: 'codeBlock',
			value: 'x',
			lang: 'js'
		});
	});

	it('keeps a math fence with more in its info string a code block', () => {
		const text = '```math title="eq1"\nx^2\n```';
		const document = parseMarkdown(text, { article: true });
		const edited = editorToDocument(documentToEditor(document));
		expect(edited.children[0]).toEqual({
			type: 'codeBlock',
			value: 'x^2',
			lang: 'math',
			meta: 'title="eq1"'
		});
		expect(richTextToMarkdown(edited, { article: true })).toBe(text);
	});

	it('is written on one line, after a language, and in a fence it cannot end', () => {
		const write = (block: { lang?: string; meta?: string; value?: string }) =>
			richTextToMarkdown({
				version: 1,
				markdown: true,
				children: [{ type: 'codeBlock', value: 'x', ...block }]
			});
		expect(write({ lang: 'js', meta: 'a\nb' })).toBe('```js a b\nx\n```');
		// Read back the same: the space after the language is the writer's.
		for (const meta of [' foo', '\nfoo', '  two'])
			for (const article of [true, false]) {
				const document: RichTextDocument = {
					version: 1,
					markdown: true,
					children: [{ type: 'codeBlock', value: 'x', lang: 'js', meta }]
				};
				expect(
					sameRichText(document, parseMarkdown(richTextToMarkdown(document), { article }))
				).toBe(true);
			}
		// Without a language, the rest would be read as one.
		expect(write({ meta: 'title="a"' })).toBe('```\nx\n```');
		expect(write({ lang: 'js', meta: 'a`b' })).toBe('~~~js a`b\nx\n~~~');
		expect(write({ lang: 'js', meta: 'a`b', value: '~~~' })).toBe('~~~~js a`b\n~~~\n~~~~');
		const document = parseMarkdown(write({ lang: 'js', meta: 'a`b', value: '~~~' }), {
			article: true
		});
		expect(document.children[0]).toEqual({
			type: 'codeBlock',
			value: '~~~',
			lang: 'js',
			meta: 'a`b'
		});
	});
});
