import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RichText from '../lib/components/RichText.svelte';
import { documentToEditor, editorToDocument } from '../lib/editor/document.js';
import { resolveLinkEmbed } from '../lib/embeds/resolve.js';
import type { LinkEmbed } from '../lib/embeds/types.js';
import { parseArticleText } from '../lib/articles/markdown.js';
import { paragraphParts, parseRichText, richTextToMarkdown } from '../lib/richtext.js';
import {
	bareTarget,
	isLinkTarget,
	linkTargetHref,
	type LinkTargets
} from '../lib/richtext/link-targets.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
const page = `at:space/${did}/works.atmo.notes.page/3fc24e2a/${did}/works.atmo.notes.document/self`;
const record = `at://${did}/works.atmo.notes.document/3k2a`;
const targets: LinkTargets = {
	match: ['at'],
	href: (url) => `/note/${encodeURIComponent(url.split('/')[3] ?? '')}`
};

const parse = (text: string, linkTargets?: LinkTargets) =>
	parseRichText(text, { markdown: true, article: true, linkTargets });

describe('link targets', () => {
	it('keep only what the app allows, never dangerous schemes', () => {
		expect(isLinkTarget(page, targets)).toBe(true);
		expect(isLinkTarget(record, targets)).toBe(true);
		expect(isLinkTarget(page, undefined)).toBe(false);
		expect(isLinkTarget('mailto:a@b.c', targets)).toBe(false);
		expect(isLinkTarget('https://example.com', { match: () => true })).toBe(false);
		for (const bad of [
			'javascript:alert(1)',
			'JavaScript:alert(1)',
			'data:text/html,<b>x</b>',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://x/1',
			'at:a b',
			'at:a\\b',
			'at:a\u0000b'
		]) {
			expect(isLinkTarget(bad, { match: () => true }), bad).toBe(false);
			expect(
				isLinkTarget(bad, { match: ['javascript', 'data', 'vbscript', 'file', 'blob', 'at'] })
			).toBe(false);
		}
		expect(
			isLinkTarget(page, {
				match: () => {
					throw new Error('no');
				}
			})
		).toBe(false);
		expect(bareTarget(`  ${page} `)).toBe(page);
	});

	it('become an href only through the app, and only a safe one', () => {
		expect(linkTargetHref(page, targets)).toBe('/note/3fc24e2a');
		expect(linkTargetHref(page, { match: ['at'] })).toBeUndefined();
		expect(
			linkTargetHref(page, { match: ['at'], href: () => 'javascript:alert(1)' })
		).toBeUndefined();
		expect(linkTargetHref(page, { match: ['at'], href: () => '//evil.example' })).toBeUndefined();
		expect(linkTargetHref(page, { match: ['at'], href: () => page })).toBeUndefined();
		expect(linkTargetHref('javascript:x', { match: () => true, href: () => '/x' })).toBeUndefined();
	});

	it('are text without the opt-in, links with it', () => {
		const text = `See [the plan](${page}) and [x](javascript:alert(1)).`;
		const plain = parse(text).children[0];
		expect(JSON.stringify(plain)).not.toContain('"link"');
		const kept = parse(text, targets).children[0];
		expect(kept).toEqual({
			type: 'paragraph',
			children: [
				{ type: 'text', value: 'See ' },
				{ type: 'link', url: page, children: [{ type: 'text', value: 'the plan' }] },
				{ type: 'text', value: ' and x.' }
			]
		});
		// The same through the article helper, and with reference definitions.
		expect(JSON.stringify(parseArticleText(`[a][1]\n\n[1]: ${record}`, null, targets))).toContain(
			`"url":"${record}"`
		);
	});

	it('round-trip through Markdown and the editor unchanged', () => {
		for (const text of [
			`See [the plan](${page}).`,
			`[${page}](${page})`,
			`[**bold**](${record}) and [web](https://example.com/)`
		]) {
			const document = parse(text, targets);
			expect(richTextToMarkdown(document, { article: true })).toBe(text);
			const json = documentToEditor(document);
			expect(JSON.stringify(json)).toContain(`"href":"${text.includes(page) ? page : record}"`);
			expect(richTextToMarkdown(editorToDocument(json, targets), { article: true })).toBe(text);
			// Without the opt-in, saving drops the link and keeps its label.
			expect(richTextToMarkdown(editorToDocument(json), { article: true })).not.toContain('](at');
		}
	});

	it('render with the app href, or as text without one', () => {
		const content = parse(`See [the plan](${page}).`, targets);
		const { body } = render(RichText, { props: { content, linkTargets: targets } });
		expect(body).toContain('href="/note/3fc24e2a"');
		expect(body).not.toContain('target="_blank"');
		expect(body).not.toContain('at:space');
		const bare = render(RichText, { props: { content, linkTargets: { match: ['at'] } } }).body;
		expect(bare).not.toContain('<a');
		expect(bare).toContain('the plan');
		// A document made elsewhere: without the app's opt-in, no href at all.
		expect(render(RichText, { props: { content } }).body).not.toContain('<a');
		const evil = render(RichText, {
			props: { content, linkTargets: { match: ['at'], href: () => 'javascript:alert(1)' } }
		}).body;
		expect(evil).not.toContain('javascript:');
	});

	it('can be embeds alone on their line with matchTarget', () => {
		const pageEmbed: LinkEmbed<{ id: string }> = {
			id: 'page',
			label: 'Page',
			match: () => null,
			matchTarget: (url) => (url.startsWith('at:space/') ? { id: url } : null),
			load: () => import('./LinkEmbedFixture.svelte')
		};
		const isEmbed = (url: string) => !!resolveLinkEmbed(url, [pageEmbed]);
		expect(resolveLinkEmbed(page, [pageEmbed])?.ref).toEqual({ id: page });
		expect(
			resolveLinkEmbed('javascript:x', [{ ...pageEmbed, matchTarget: () => ({ id: 'x' }) }])
		).toBeNull();
		expect(resolveLinkEmbed(` ${page}`, [pageEmbed])).toBeNull();
		for (const text of [page, `[${page}](${page})`]) {
			const [block] = parse(text, targets).children;
			expect(
				paragraphParts((block as { children: unknown }).children, isEmbed, { atUri: true })[0].embed
			).toBe(page);
			// Not offered to predicates that expect web links only.
			expect(paragraphParts((block as { children: unknown }).children, isEmbed)[0].embed).toBe(
				undefined
			);
		}
		// In the editor it is an embed block, saved back as the line it was.
		const json = documentToEditor(parse(page, targets), isEmbed);
		expect(json.content?.[0]).toEqual({ type: 'linkEmbed', attrs: { url: page } });
		expect(richTextToMarkdown(editorToDocument(json, targets), { article: true })).toBe(page);
	});

	it('refuse C1 control characters, and open mail and phone links in place', () => {
		expect(bareTarget('at:a\u0085b')).toBeUndefined();
		expect(bareTarget('at:a\u009bb')).toBeUndefined();
		expect(bareTarget('at:a\u00a9b')).toBe('at:a\u00a9b');
		const content = parse(`[mail](${page})`, targets);
		const body = render(RichText, {
			props: { content, linkTargets: { match: ['at'], href: () => 'mailto:a@example.com' } }
		}).body;
		expect(body).toContain('href="mailto:a@example.com"');
		expect(body).not.toContain('target="_blank"');
	});
});
