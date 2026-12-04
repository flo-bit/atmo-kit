import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import RichText from '../lib/components/RichText.svelte';
import {
	documentToEditor,
	editorToDocument,
	parseMarkdown,
	richTextToMarkdown,
	richTextToPlainText,
	sameRichText,
	type MarkdownOptions
} from '../lib/richtext.js';

const KEEP: MarkdownOptions = {
	article: true,
	detectLinks: true,
	keepHtml: true,
	keepFrontMatter: true,
	keepLineEndings: true
};
const parse = (text: string, options: MarkdownOptions = KEEP) => parseMarkdown(text, options);
const write = (text: string) => richTextToMarkdown(parse(text), { article: true });
/** Markdown → document → editor → document → Markdown, as `RichTextEditor` does it. */
function throughEditor(text: string): string {
	const document = parse(text);
	const edited = editorToDocument(documentToEditor(document));
	expect(sameRichText(document, edited)).toBe(true);
	return richTextToMarkdown(edited, { article: true });
}

const exact = [
	'<Note>\nHello **x**\n</Note>',
	'<Note>\n\nHello **x**\n\n</Note>',
	'<Steps>\n  <Step title="a">\n    Do this\n  </Step>\n</Steps>\n\nAfter.',
	'Text with a <br> break and <a href="https://example.com/">a link</a>.',
	'Use `Ref` as Ref<HTMLDivElement> here.',
	'<!-- a comment -->\n\nText.',
	'<!-- a comment -->\nText right after.',
	'<!--\n\nlong\n\ncomment\n\n-->',
	'- a\n- b\n<div>x</div>',
	'# Heading\n<div>x</div>',
	'Before.\n\n<details>\n<summary>More</summary>\n\nHidden **text**.\n\n</details>\n\nAfter.',
	'| a | b |\n| --- | --- |\n| one<br>two | x |',
	'**<kbd>Ctrl</kbd>** and *<sub>2</sub>*',
	'- item\n\n  <div>\n  inside\n  </div>',
	'> <div>\n> quoted\n> </div>',
	'<img src="https://example.com/a.png" alt="a">',
	'---\ntitle: A page\ntags: [a, b]\n---\n\n# Hello',
	'---\ntitle: A page\n---\n# Hello',
	'---\ntitle: A page\n---',
	'+++\ntitle = "A page"\n+++\n\nText.',
	'---\ntitle: x\n---\n\n<Note>\nhi\n</Note>\n\nText <b>bold</b>.',
	'Tags in a row: <b><i>x</i></b>, and `code` beside <kbd>K</kbd>.',
	'A <span\nclass="x">tag</span> over two lines.'
];

describe('keepHtml and keepFrontMatter', () => {
	it.each(exact)('writes back byte for byte: %j', (text) => {
		const document = parse(text);
		expect(document.complete).toBeUndefined();
		expect(write(text)).toBe(text);
		if (!process.env.SKIP_EDITOR) expect(throughEditor(text)).toBe(text);
	});

	it.each(exact)('with CRLF too: %j', (text) => {
		const crlf = text.replaceAll('\n', '\r\n');
		const document = parse(crlf);
		expect(document.fallbacks).toBeUndefined();
		expect(document.lineEnding).toBe(text.includes('\n') ? '\r\n' : undefined);
		expect(write(crlf)).toBe(crlf);
		if (!process.env.SKIP_EDITOR) expect(throughEditor(crlf).replaceAll('\r\n', '\n')).toBe(text);
	});

	it('keeps HTML as written, in blocks and in a line', () => {
		expect(parse('<div>\n*x*\n</div>\n\na <b>b</b>').children).toEqual([
			{ type: 'html', value: '<div>\n*x*\n</div>' },
			{
				type: 'paragraph',
				children: [
					{ type: 'text', value: 'a ' },
					{ type: 'html', value: '<b>' },
					{ type: 'text', value: 'b' },
					{ type: 'html', value: '</b>' }
				]
			}
		]);
	});

	it('keeps front matter only at the very start', () => {
		const document = parse('---\ntitle: x\n---\n\nText');
		expect(document.children[0]).toEqual({ type: 'frontMatter', value: '---\ntitle: x\n---' });
		// A rule and a paragraph, not front matter.
		expect(parse('---\n\ntitle: x\n---').children[0].type).toBe('thematicBreak');
		expect(parse('Text\n\n---\ntitle: x\n---').children.some((b) => b.type === 'frontMatter')).toBe(
			false
		);
	});

	it('reports fallbacks after front matter at their place in the text', () => {
		const text = '---\na: b\n---\n\n[x](javascript:alert(1))';
		expect(parse(text).fallbacks).toEqual([{ reason: 'link', offset: 14 }]);
	});

	it('reports fallbacks in a CRLF text at their place in it', () => {
		const text = 'a\r\n\r\n[x](javascript:alert(1))';
		expect(parse(text).fallbacks).toEqual([{ reason: 'link', offset: 5 }]);
	});

	it('keeps the fallback for mixed line endings', () => {
		const text = 'a\r\nb\nc';
		const document = parse(text);
		expect(document.lineEnding).toBeUndefined();
		expect(document.fallbacks?.map((fallback) => fallback.reason)).toEqual(['lineEndings']);
		expect(parse('a\rb').fallbacks?.map((fallback) => fallback.reason)).toEqual(['lineEndings']);
	});

	it('writes the HTML a document holds unescaped, even when edited', () => {
		const document = parse('<div>x</div>');
		const edited = {
			...document,
			children: [{ type: 'html' as const, value: '<span>*y*</span>' }]
		};
		expect(richTextToMarkdown(edited, { article: true })).toBe('<span>*y*</span>');
	});

	it('ends an HTML block with an empty line when the next block would join it', () => {
		const document = parse('<!-- c -->\nText');
		const html = document.children[0];
		expect(html).toEqual({ type: 'html', value: '<!-- c -->', tightAfter: true });
		const changed = {
			...document,
			children: [
				{ type: 'html' as const, value: '<div>c', tightAfter: true as const },
				document.children[1]
			]
		};
		expect(richTextToMarkdown(changed, { article: true })).toBe('<div>c\n\nText');
	});

	it('sets HTML apart where writing it as it was would read differently', () => {
		// The tag was read as a block of its own in the item; written back under the paragraph,
		// it would join it.
		const text = '5. Combining.\n<img src="a.gif" />\n\nNext.';
		const document = parse(text);
		expect(document.children[0]).toMatchObject({
			type: 'list',
			items: [[{ type: 'paragraph' }, { type: 'html', tightBefore: true }]]
		});
		const written = richTextToMarkdown(document, { article: true });
		expect(written).toBe('5. Combining.\n\n   <img src="a.gif" />\n\nNext.');
		expect(sameRichText(document, parse(written))).toBe(true);
	});

	it('has the source as plain text, without comments and front matter', () => {
		const document = parse(
			'---\na: b\n---\n\n<!-- hidden -->\n\n<Note>\nSee this\n</Note>\n\nA <b>b</b> c'
		);
		expect(richTextToPlainText(document)).toBe('<Note>\nSee this\n</Note>\n\nA <b>b</b> c');
	});
});

describe('without the options', () => {
	const text = '---\ntitle: x\n---\n\n<div>x</div>\n\na <b>b</b>';

	it('reads HTML and front matter as before', () => {
		const document = parse(text, { article: true });
		expect(document.children.some((block) => block.type === 'html')).toBe(false);
		expect(document.children.some((block) => block.type === 'frontMatter')).toBe(false);
		expect(document.fallbacks?.map((fallback) => fallback.reason)).toEqual([
			'frontMatter',
			'html',
			'html',
			'html'
		]);
		expect(parse(text.replaceAll('\n', '\r\n'), { article: true }).lineEnding).toBeUndefined();
	});

	it('writes the same as before', () => {
		expect(richTextToMarkdown(parse(text, { article: true }), { article: true })).toBe(
			'---\n\n## title: x\n\n\\<div>x\\</div>\n\na \\<b>b\\</b>'
		);
	});
});

describe('reading', () => {
	const hostile =
		'<script>alert(1)</script>\n\nText <img src=x onerror="alert(2)"> and <!-- note -->.\n\n<!-- hidden -->';

	it('never inserts HTML as HTML', () => {
		const { body } = render(RichText, { props: { content: parse(hostile) } });
		expect(body).not.toContain('<script>');
		expect(body).not.toContain('<img');
		expect(body).toContain('&lt;script>alert(1)&lt;/script>');
		expect(body).toContain('&lt;img src=x onerror="alert(2)">');
		// Comments are not shown.
		expect(body).not.toContain('note');
		expect(body).not.toContain('hidden');
	});

	it('hides a comment in a line, also with spaces around it', () => {
		const content = {
			version: 1 as const,
			markdown: true,
			children: [
				{ type: 'paragraph' as const, children: [{ type: 'html' as const, value: ' <!-- c --> ' }] }
			]
		};
		expect(render(RichText, { props: { content } }).body).not.toContain('<code');
	});

	it('shows front matter as its source', () => {
		const { body } = render(RichText, { props: { content: parse('---\ntitle: x\n---\n\nText') } });
		expect(body).toMatch(/<pre[^>]*data-front-matter[^>]*><code>---\ntitle: x\n---<\/code><\/pre>/);
	});

	it('gives the raw value to the app', () => {
		const calls: [string, boolean][] = [];
		const html = createRawSnippet((value: () => string, options: () => { block: boolean }) => {
			calls.push([value(), options().block]);
			return { render: () => `<span data-rendered="${options().block}"></span>` };
		});
		const { body } = render(RichText, { props: { content: parse(hostile), html } });
		expect(calls).toEqual([
			['<script>alert(1)</script>', true],
			['<img src=x onerror="alert(2)">', false],
			['<!-- note -->', false],
			['<!-- hidden -->', true]
		]);
		expect(body).not.toContain('<script>');
		expect(body).toContain('data-rendered="true"');
		expect(body).toContain('data-rendered="false"');
	});
});

describe('review fixes', () => {
	it('writes text without HTML or front matter as before, also +++ without the options', () => {
		const text = '+++\na = 1\n+++';
		expect(richTextToMarkdown(parseMarkdown(text), {})).toBe(text);
		// Article Markdown wraps the lines, as 0.29 did.
		expect(richTextToMarkdown(parseMarkdown(text, { article: true }), { article: true })).toBe(
			'+++ a = 1 +++'
		);
	});

	it('writes HTML that spans lines in a heading or a cell on one line', () => {
		const heading = parse('Hello <a\nhref="x">link</a>\n===');
		const written = richTextToMarkdown(heading, { article: true });
		expect(written).toBe('# Hello <a href="x">link</a>');
		expect(parse(written).children).toEqual([
			{
				type: 'heading',
				depth: 1,
				children: [
					{ type: 'text', value: 'Hello ' },
					{ type: 'html', value: '<a href="x">' },
					{ type: 'text', value: 'link' },
					{ type: 'html', value: '</a>' }
				]
			}
		]);
		const cell = {
			...parse('| a |\n| --- |\n| b |'),
			children: [
				{
					type: 'table' as const,
					align: [null],
					rows: [
						[[{ type: 'html' as const, value: '<a\nhref="x">' }]],
						[[{ type: 'text' as const, value: 'b' }]]
					]
				}
			]
		};
		expect(richTextToMarkdown(cell, { article: true })).toBe('| <a href="x"> |\n| --- |\n| b |');
	});

	it('keeps HTML next to what it followed when another block needs setting apart', () => {
		const text = '<!-- c -->\nText\n\n5. Combining.\n<img src="a.gif" />\n\n---\n\n- a\n\n* b';
		const document = parse(text);
		const written = richTextToMarkdown(document, { article: true });
		expect(written).toBe(
			'<!-- c -->\nText\n\n5. Combining.\n\n   <img src="a.gif" />\n\n---\n\n- a\n\n* b'
		);
		expect(sameRichText(document, parse(written))).toBe(true);
		const front = '---\ntitle: Hello\n---\nBody\n\n1. x\n\n   <div>y</div>\n- z';
		const fm = parse(front);
		const out = richTextToMarkdown(fm, { article: true });
		expect(out.startsWith('---\ntitle: Hello\n---\nBody\n\n')).toBe(true);
		expect(sameRichText(fm, parse(out))).toBe(true);
	});
});

describe('front matter fences', () => {
	it('closes each fence with its own kind', () => {
		const toml = '+++\ndesc = """\n---\n"""\n+++\n\nBody';
		expect(parse(toml).children[0]).toEqual({
			type: 'frontMatter',
			value: '+++\ndesc = """\n---\n"""\n+++'
		});
		expect(write(toml)).toBe(toml);
		const yaml = '---\ndesc: |\n+++\n---\n\nBody';
		expect(parse(yaml).children[0]).toEqual({
			type: 'frontMatter',
			value: '---\ndesc: |\n+++\n---'
		});
		expect(write(yaml)).toBe(yaml);
	});

	it('keeps a byte order mark before front matter, or says it fell back', () => {
		const text = '\uFEFF---\ntitle: x\n---\n\nBody';
		expect(parse(text).fallbacks).toBeUndefined();
		expect(write(text)).toBe(text);
		expect(
			parseMarkdown(text, { article: true }).fallbacks?.map((fallback) => fallback.reason)
		).toEqual(['frontMatter']);
	});

	it('takes front matter that starts with a comment', () => {
		const text = '---\n# settings\ntitle: x\n---\n\nBody';
		expect(parse(text).children[0].type).toBe('frontMatter');
		expect(write(text)).toBe(text);
		// A rule, then a heading, then a rule is no front matter.
		expect(parse('---\n# Title\n---').children[0].type).toBe('thematicBreak');
	});
});

describe('inlineText', () => {
	it('gives the text of any inline node from the rich text entry', async () => {
		const { inlineText } = await import('../lib/richtext.js');
		expect(inlineText({ type: 'html', value: '<b><!-- c -->' })).toBe('<b>');
		expect(inlineText({ type: 'strong', children: [{ type: 'code', value: 'x' }] })).toBe('x');
		expect(inlineText({ type: 'break' })).toBe('\n');
		expect(inlineText({ type: 'someday', value: 'y' })).toBe('y');
	});
});
