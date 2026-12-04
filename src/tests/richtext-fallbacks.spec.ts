import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RichText from '../lib/components/RichText.svelte';
import {
	documentToEditor,
	editorToDocument,
	parseMarkdown,
	richTextToMarkdown,
	sameRichText,
	type MarkdownFallbackReason
} from '../lib/richtext.js';
import {
	keptLink,
	linkTargetHref,
	relativeLink,
	type LinkTargets
} from '../lib/richtext/link-targets.js';

const parse = (text: string, linkTargets?: LinkTargets) =>
	parseMarkdown(text, { article: true, detectLinks: true, linkTargets });

/** Markdown → document → editor → document → Markdown, as `RichTextEditor` does it. */
function throughEditor(text: string, linkTargets?: LinkTargets): string {
	const document = parse(text, linkTargets);
	return richTextToMarkdown(editorToDocument(documentToEditor(document), linkTargets), {
		article: true
	});
}

const reasons = (text: string, article = true) =>
	(parseMarkdown(text, { article }).fallbacks ?? []).map((fallback) => fallback.reason);

describe('code inside links and formatting', () => {
	it.each([
		'**`x`**',
		'*`x`*',
		'~~`x`~~',
		'==`x`==',
		'[`x`](https://example.com/)',
		'[see `x` here](https://example.com/)',
		'[**`x`**](https://example.com/)',
		'**_`x`_**',
		'**a *b `c` d* e**',
		'~~**`x`** and *`y`*~~',
		'[`a` and `b`](https://example.com/a)',
		'**$x^2$**',
		'[$x$](https://example.com/)',
		'==a `b` $c$==',
		'`x` **`y`** `z`',
		'| a | **`b`** |\n| --- | --- |\n| [`c`](https://example.com/) | *`d`* |',
		'# A **`heading`**',
		'- [`item`](/docs)\n- **`two`**'
	])('keeps them through the editor: %s', (text) => {
		expect(richTextToMarkdown(parse(text), { article: true })).toBe(text);
		expect(throughEditor(text)).toBe(text);
	});

	it('puts the code mark inside the others', () => {
		const json = documentToEditor(parse('[**`x`**](https://example.com/)'));
		expect(json.content?.[0].content).toEqual([
			{
				type: 'text',
				text: 'x',
				marks: [
					{ type: 'link', attrs: { href: 'https://example.com/' } },
					{ type: 'bold' },
					{ type: 'code' }
				]
			}
		]);
	});

	it('renders the same when reading', () => {
		const { body } = render(RichText, {
			props: { content: parse('[**`x`**](https://example.com/) and *$y$*') }
		});
		const html = body.replace(/<!--[^]*?-->/g, '');
		expect(html).toMatch(
			/<a [^>]*href="https:\/\/example.com\/"[^>]*><strong[^>]*><code[^>]*>x<\/code><\/strong><\/a>/
		);
		expect(html).toMatch(/<em><code[^>]*>y<\/code><\/em>/);
	});
});

describe('nested emphasis', () => {
	it('does not escape punctuation it does not need to', () => {
		for (const text of ['***Wow, nice!***', '*__Wow, nice!__*', '__*Wow, nice!*__']) {
			const written = richTextToMarkdown(parse(text), { article: true });
			expect(written).toBe('**_Wow, nice!_**');
			expect(richTextToMarkdown(parse(written), { article: true })).toBe(written);
		}
	});
});

describe('relative links', () => {
	it.each([
		'[docs](/docs)',
		'[other](other.md)',
		'[deep](../x.md#y)',
		'[here](#heading)',
		'[query](?q=1)',
		'[spaced](<my file.md>)',
		'See [the **guide**](./guide.md) and [`api`](api.md).',
		'![diagram](images/a.png)'
	])('are kept in the document and the Markdown: %s', (text) => {
		const document = parse(text);
		expect(document.complete).toBeUndefined();
		expect(richTextToMarkdown(document, { article: true })).toBe(text);
		expect(throughEditor(text)).toBe(text);
	});

	it('keep reference links, written in place', () => {
		expect(richTextToMarkdown(parse('[a][x]\n\n[x]: /docs'), { article: true })).toBe('[a](/docs)');
	});

	it('are never kept with a scheme the kit refuses', () => {
		for (const url of [
			'javascript:alert(1)',
			'JAVASCRIPT:alert(1)',
			'vbscript:x',
			'data:text/html,x',
			'file:///etc/passwd'
		]) {
			expect(relativeLink(url)).toBeUndefined();
			expect(keptLink(url, { relative: () => '/x' })).toBeUndefined();
			expect(JSON.stringify(parse(`[a](${url})`).children)).not.toContain('"link"');
		}
		// An entity or escape does not hide a scheme from the parser.
		expect(JSON.stringify(parse('[a](&#106;avascript:alert(1))').children)).not.toContain('"link"');
		expect(relativeLink('a\u0000b')).toBeUndefined();
		expect(relativeLink('a\u0085b')).toBeUndefined();
	});

	it('are only paths, fragments and queries: no network path or hidden scheme', () => {
		for (const url of [
			'//evil.com',
			'\\\\evil.com',
			'/\\evil.com',
			'%2F%2Fevil.com',
			'/%2fevil.com',
			'%5c%5cevil.com',
			' javascript:alert(1)',
			'/docs ',
			'\u200bjavascript:x',
			'\u202ejavascript:x',
			'\ufeff/docs',
			'a\u00adb'
		]) {
			expect(relativeLink(url), JSON.stringify(url)).toBeUndefined();
			const seen: string[] = [];
			expect(linkTargetHref(url, { relative: (u) => (seen.push(u), '/x') })).toBeUndefined();
			expect(seen).toEqual([]);
		}
		for (const text of ['[a](//evil.com)', '[a](< javascript:alert(1)>)', '[a](/\\evil.com)']) {
			const document = parse(text);
			expect(JSON.stringify(document.children), text).not.toContain('"link"');
			expect(document.fallbacks?.map((fallback) => fallback.reason)).toEqual(['link']);
		}
		for (const url of ['/docs', 'other.md', '../x.md#y', '#a', '?q=1', 'a%20b.md', 'é.md'])
			expect(relativeLink(url)).toBe(url);
	});

	it('become an href only through the app, and only a safe one', () => {
		const relative: LinkTargets = { relative: (url) => `/notes/${url.replace(/\.md$/, '')}` };
		expect(linkTargetHref('other.md', relative)).toBe('/notes/other');
		expect(linkTargetHref('other.md', undefined)).toBeUndefined();
		expect(linkTargetHref('/docs', { match: ['at'] })).toBeUndefined();
		for (const evil of ['javascript:alert(1)', '//evil.example', '/\\evil.example', ' /x'])
			expect(linkTargetHref('/docs', { relative: () => evil }), evil).toBeUndefined();
		expect(
			linkTargetHref('/docs', {
				relative: () => {
					throw new Error('no');
				}
			})
		).toBeUndefined();
		// The app's resolver only sees relative links, never a scheme.
		const seen: string[] = [];
		linkTargetHref('at://x', {
			relative: (url) => (seen.push(url), '/x')
		});
		expect(seen).toEqual([]);
	});

	it('render as text without the opt-in, as before', () => {
		const content = parse('See [docs](/docs), [here](#top) and [far](//evil.example).');
		const { body } = render(RichText, { props: { content } });
		expect(body).not.toContain('<a');
		expect(body.replace(/<!--[^]*?-->/g, '')).toContain('See docs, here and far.');
		const linked = render(RichText, {
			props: { content, linkTargets: { relative: (url) => (url === '/docs' ? '/kit/docs' : url) } }
		}).body;
		expect(linked).toContain('href="/kit/docs"');
		expect(linked).toContain('href="#top"');
		// `//host` is never an href, whatever the app returns.
		expect(linked).not.toContain('evil.example"');
		expect(linked).not.toContain('target="_blank"');
	});

	it('an image with a relative destination is shown only through the app', () => {
		const content = parse('![diagram](images/a.png)');
		expect(content.children[0]).toEqual({ type: 'image', url: 'images/a.png', alt: 'diagram' });
		expect(render(RichText, { props: { content } }).body).not.toContain('<img');
		const shown = render(RichText, {
			props: { content, imageSrc: (url: string) => `/files/${url}` }
		}).body;
		expect(shown).toContain('src="/files/images/a.png"');
	});
});

describe('fallbacks', () => {
	it('a text read completely says nothing', () => {
		const document = parse('# Title\n\n**bold** [a](/b) `c`\n\n- [ ] task\n\n[^1]\n\n[^1]: note');
		expect(document.complete).toBeUndefined();
		expect(document.fallbacks).toBeUndefined();
	});

	it.each<[string, MarkdownFallbackReason]>([
		['a'.repeat(200_001), 'length'],
		['*'.repeat(20_001), 'delimiters'],
		['> - > - > - > - > - x', 'containers'],
		[`${' '.repeat(40)}- x`, 'indent'],
		[
			Array.from({ length: 18 }, (_, i) => (i % 2 ? '_a ' : '*a ')).join('') +
				Array.from({ length: 18 }, (_, i) => (i % 2 ? ' b*' : ' b_')).join(''),
			'depth'
		],
		['[a](javascript:alert(1))', 'link'],
		['[a](https://example.com "title")', 'linkTitle'],
		['[](https://example.com)', 'link'],
		['| ![a](https://example.com/a.png) |\n| --- |\n| b |', 'image'],
		[`[^${'x'.repeat(101)}]\n\n[^${'x'.repeat(101)}]: note`, 'footnote'],
		['text\n\n[unused]: https://example.com', 'definition'],
		['[a][x]\n\n[x]: /one\n[x]: /two', 'definition'],
		['```js title="a.js"\nx\n```', 'codeMeta'],
		['<b>bold</b>', 'html']
	])('names what it gave up on: %#', (text, reason) => {
		const document = parseMarkdown(text, { article: true });
		expect(document.complete).toBe(false);
		expect(document.fallbacks?.map((fallback) => fallback.reason)).toContain(reason);
	});

	it('tells where, and counts tables past the cell limit', () => {
		expect(parseMarkdown('ok\n\n<b>x</b>', { article: true }).fallbacks?.[0]).toEqual({
			reason: 'html',
			offset: 4
		});
		const row = `|${' a |'.repeat(100)}`;
		const table = [row, `|${' --- |'.repeat(100)}`, ...Array.from({ length: 120 }, () => row)].join(
			'\n'
		);
		expect(reasons(`${table}\n\n${table}`)).toContain('tableCells');
	});

	it('names front matter, other line endings and an image inside a sentence', () => {
		expect(reasons('---\ntitle: x\ntags: [a]\n---\n\n# Hi')).toEqual(['frontMatter']);
		expect(reasons('+++\ntitle = "x"\n+++\n\nHi')).toEqual(['frontMatter']);
		expect(reasons('Text\n\n---\n\nmore')).toEqual([]);
		// A rule at the start, another later: no front matter.
		expect(reasons('---\n\nHello\n\n---\n\nBye')).toEqual([]);
		expect(reasons('---\nJust a line\n---')).toEqual([]);
		expect(reasons('---\n- a\n- b\n---')).toEqual([]);
		expect(reasons('---\r\nlayout: post\r\n---\r\nHi')).toEqual(['frontMatter', 'lineEndings']);
		expect(parseMarkdown('a\r\nb (c)', { article: true }).fallbacks).toEqual([
			{ reason: 'lineEndings', offset: 1 }
		]);
		expect(reasons('x ![a](https://example.com/a.png) y')).toEqual(['image']);
		expect(reasons('![a](https://example.com/a.png)')).toEqual([]);
		// Also when the page is past a limit.
		expect(reasons(`---\nx: 1\n---\n${'a'.repeat(200_001)}`)).toEqual(['length', 'frontMatter']);
	});

	it('lists every reason, however many of one come first', () => {
		const text = `${'<b>x</b>\n\n'.repeat(150)}[a](https://example.com "title")`;
		const found = reasons(text);
		expect(found.filter((reason) => reason === 'html')).toHaveLength(100);
		expect(found).toContain('linkTitle');
	});

	it('outside articles, images are links and say so', () => {
		expect(reasons('![a](https://example.com/a.png)', false)).toEqual(['image']);
	});

	it('the editor mapping can be checked without an editor', () => {
		for (const text of ['**`x`**', '[a](/docs)', '***Wow, nice!***', '- [x] done\n- [ ] not']) {
			const document = parse(text);
			expect(sameRichText(document, editorToDocument(documentToEditor(document)))).toBe(true);
		}
	});
});

describe('formatting around links', () => {
	it.each([
		'请看[**文档**](https://x.com/)**的说明**。',
		'詳しくは[*こちら*](https://x.com/)*の記事*を参照',
		'Ver[**docs**](https://x.com/)**more**',
		'~~**a** b~~'
	])('reads back as written, through the editor too: %s', (text) => {
		const document = parse(text);
		const written = richTextToMarkdown(document, { article: true });
		expect(sameRichText(parse(written), document)).toBe(true);
		const edited = editorToDocument(documentToEditor(document));
		expect(sameRichText(parse(richTextToMarkdown(edited, { article: true })), document)).toBe(true);
	});

	it('escapes heavily with the longest mark outside before giving up on it', () => {
		// Neither order reads back with minimal escaping; escaped, only the longest-outside one does.
		const document = {
			version: 1 as const,
			markdown: true,
			children: [
				{
					type: 'paragraph' as const,
					children: [
						{
							type: 'link' as const,
							url: 'https://x.com/',
							children: [
								{ type: 'emphasis' as const, children: [{ type: 'text' as const, value: ' x! ' }] }
							]
						},
						{
							type: 'emphasis' as const,
							children: [
								{ type: 'delete' as const, children: [{ type: 'text' as const, value: '*a' }] }
							]
						},
						{ type: 'delete' as const, children: [{ type: 'text' as const, value: 'a~' }] }
					]
				}
			]
		};
		const edited = editorToDocument(documentToEditor(document));
		const written = richTextToMarkdown(edited, { article: true });
		expect(sameRichText(parse(written), edited), written).toBe(true);
	});

	it('every combination of marks around a link reads back the same', () => {
		// A small deterministic generator, so that a failure can be reproduced.
		let seed = 1;
		const random = (n: number) => {
			seed = (seed * 1103515245 + 12345) % 2 ** 31;
			// The high bits: the low ones of this generator repeat in short cycles.
			return (seed >>> 16) % n;
		};
		const styles = ['strong', 'emphasis', 'delete', 'highlight'] as const;
		const words = ['a', 'Ver', '文档', 'x!', '(b)', '1'];
		type Inline = import('../lib/richtext.js').RichTextInline;
		const wrap = (node: Inline, count: number): Inline => {
			let result = node;
			for (let index = 0; index < count; index++)
				result = { type: styles[random(styles.length)], children: [result] } as Inline;
			return result;
		};
		for (let round = 0; round < 2_000; round++) {
			const children: Inline[] = [];
			for (let piece = 0; piece < 2 + random(4); piece++) {
				const text: Inline = { type: 'text', value: words[random(words.length)] };
				const inner = random(3) ? text : ({ type: 'code', value: 'c' } as Inline);
				const node =
					random(3) === 0
						? ({
								type: 'link',
								url: random(2) ? 'https://x.com/' : '/docs',
								children: [wrap(inner, random(3))]
							} as Inline)
						: wrap(inner, random(3));
				children.push(random(2) ? node : wrap(node, 1));
			}
			const document = {
				version: 1 as const,
				markdown: true,
				children: [{ type: 'paragraph' as const, children }]
			};
			const edited = editorToDocument(documentToEditor(document));
			const written = richTextToMarkdown(edited, { article: true });
			expect(sameRichText(parse(written), edited), `${round}: ${written}`).toBe(true);
		}
	});

	it('writes a long line in linear time', () => {
		const line = (count: number) => ({
			version: 1 as const,
			markdown: true,
			children: [
				{
					type: 'paragraph' as const,
					children: Array.from({ length: count }, (_, index) =>
						index % 2
							? { type: 'strong' as const, children: [{ type: 'text' as const, value: 'word ' }] }
							: {
									type: 'strong' as const,
									children: [
										{
											type: 'emphasis' as const,
											children: [{ type: 'text' as const, value: 'word ' }]
										}
									]
								}
					)
				}
			]
		});
		const time = (count: number) => {
			const start = performance.now();
			richTextToMarkdown(line(count), { article: true });
			return performance.now() - start;
		};
		time(2_000);
		// About 0.2 s for 80,000 words; quadratic, it took seconds and 4× per doubling.
		const small = time(20_000);
		const large = time(80_000);
		expect(large).toBeLessThan(1_500);
		expect(large / Math.max(small, 1)).toBeLessThan(10);
	});
});
