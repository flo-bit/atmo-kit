import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CODE_LANGUAGES, resolveCodeLanguage } from '../lib/richtext/code-languages.js';

const hex = (value: string) =>
	[1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16));
const luminance = (value: string) => {
	const [r, g, b] = hex(value).map((channel) => {
		const c = channel / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
};

describe('code languages', () => {
	it('know the names atmo.blog highlights by', () => {
		for (const [name, language] of [
			['ts-tags', 'typescript'],
			['shellscript', 'bash'],
			['jsonc', 'json'],
			['svelte', 'xml'],
			['docker', 'dockerfile']
		])
			expect(resolveCodeLanguage(name, CODE_LANGUAGES), name).toMatchObject({ name: language });
	});

	it('have colours that meet 4.5:1 on the code backgrounds', () => {
		const css = readFileSync(new URL('../lib/articles/code-theme.css', import.meta.url), 'utf8');
		const pairs = [...css.matchAll(/(?<!-)color: light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/g)].map(
			([, light, dark]) => [light, dark]
		);
		expect(pairs.length).toBeGreaterThan(10);
		for (const [light, dark] of pairs) {
			// zinc-100 and the editor's mix of zinc-100 and zinc-200; zinc-950.
			for (const background of ['#f4f4f5', '#ebebed'])
				expect(contrast(light, background)).toBeGreaterThanOrEqual(4.5);
			expect(contrast(dark, '#09090b')).toBeGreaterThanOrEqual(4.5);
		}
		// Additions and deletions on their own backgrounds.
		expect(contrast('#1e7733', '#f0fff4')).toBeGreaterThanOrEqual(4.5);
		expect(css).toContain('light-dark(#1e7733, #aff5b4)');
	});
});
