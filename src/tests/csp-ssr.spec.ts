import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import PaletteApply from '../lib/components/PaletteApply.svelte';
import ThemeApply from '../lib/events/ThemeApply.svelte';
import {
	inlineScript,
	kitInlineScriptHashes,
	kitInlineScripts,
	PALETTE_APPLY_SCRIPT,
	THEME_APPLY_SCRIPT
} from '../lib/csp.js';

const scripts = (html: string) =>
	[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attributes, body]) => ({
		attributes,
		body
	}));
const hostile = '"></script><script>alert(1)</script>';

describe('inline scripts', () => {
	it('have the hashes Kit exports', () => {
		expect(kitInlineScripts).toEqual([THEME_APPLY_SCRIPT, PALETTE_APPLY_SCRIPT]);
		expect(kitInlineScriptHashes).toEqual(
			kitInlineScripts.map(
				(body) => 'sha256-' + createHash('sha256').update(body, 'utf8').digest('base64')
			)
		);
	});

	it('ThemeApply has the same body for every event', () => {
		for (const props of [
			{ accentColor: 'teal', baseColor: 'stone' },
			{ accentColor: 'rose', baseColor: 'sage' },
			{},
			{ accentColor: hostile, baseColor: hostile }
		]) {
			const { head } = render(ThemeApply, { props });
			expect(scripts(head).map(({ body }) => body)).toEqual([THEME_APPLY_SCRIPT]);
			expect(head).not.toContain('alert');
		}
		const [{ attributes }] = scripts(
			render(ThemeApply, { props: { accentColor: 'teal', baseColor: 'sage' } }).head
		);
		expect(attributes).toBe(' data-accent="teal" data-base="sage"');
	});

	it('PaletteApply has the same body for every palette', () => {
		for (const props of [
			{ accent: 'teal', base: 'stone' },
			{ accent: 'rose' },
			{ base: 'slate' },
			{ accent: hostile, base: 'stone' }
		]) {
			const { head } = render(PaletteApply, { props });
			expect(scripts(head).map(({ body }) => body)).toEqual([PALETTE_APPLY_SCRIPT]);
			expect(head).not.toContain('alert');
		}
		expect(scripts(render(PaletteApply, { props: { base: 'slate' } }).head)[0].attributes).toBe(
			' data-base="slate"'
		);
		expect(render(PaletteApply, { props: { accent: hostile } }).head).not.toContain('<script');
	});

	it('escapes attribute values and drops odd attribute names', () => {
		const html = inlineScript('x', { accent: hostile, 'a b': '1', 'on"x': '2' });
		expect(html).toBe(
			'<script data-accent="&quot;&gt;&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;">x</script>'
		);
	});
});
