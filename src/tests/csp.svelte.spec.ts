import { afterEach, describe, expect, it } from 'vitest';
import { inlineScript, PALETTE_APPLY_SCRIPT, THEME_APPLY_SCRIPT } from '../lib/csp.js';
import { accentColors, baseColors } from '../lib/palettes.js';

const root = document.documentElement;
const all = [...accentColors, ...baseColors, 'sand', 'sage'];
const palette = () => [...root.classList].filter((name) => all.includes(name)).sort();

// Runs the script as the browser would run it from server-rendered HTML.
function run(html: string) {
	const template = document.createElement('template');
	template.innerHTML = html;
	const parsed = template.content.querySelector('script')!;
	const script = document.createElement('script');
	for (const { name, value } of parsed.attributes) script.setAttribute(name, value);
	script.textContent = parsed.textContent;
	document.head.append(script);
	script.remove();
}

afterEach(() => {
	root.classList.remove(...all);
	root.removeAttribute('data-atmo-own-palette');
});

describe('inline scripts', () => {
	it('ThemeApply sets the event palette before hydration', () => {
		root.classList.add('zinc', 'pink');
		run(inlineScript(THEME_APPLY_SCRIPT, { accent: 'teal', base: 'sage' }));
		expect(palette()).toEqual(['sage', 'teal']);
		run(inlineScript(THEME_APPLY_SCRIPT, { accent: 'dark', base: '"><b>' }));
		expect(palette()).toEqual(['pink', 'zinc']);
		expect(root.classList.contains('dark')).toBe(false);
	});

	it('PaletteApply sets only the chosen half and notes the own palette', () => {
		root.classList.add('zinc', 'pink');
		run(inlineScript(PALETTE_APPLY_SCRIPT, { base: 'stone' }));
		expect(palette()).toEqual(['pink', 'stone']);
		expect(root.getAttribute('data-atmo-own-palette')).toBe('pink zinc');
		run(inlineScript(PALETTE_APPLY_SCRIPT, { accent: 'rose', base: 'dark' }));
		expect(palette()).toEqual(['rose', 'stone']);
		expect(root.getAttribute('data-atmo-own-palette')).toBe('pink zinc');
	});
});
