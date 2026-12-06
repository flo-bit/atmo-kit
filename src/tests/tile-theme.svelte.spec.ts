import { afterEach, describe, expect, it } from 'vitest';
import { cleanTileTheme, hexColor, readTileTheme, tileScheme } from '../lib/tiles/theme.js';
import '../routes/layout.css';

afterEach(() => {
	document.body.innerHTML = '';
	document.documentElement.classList.remove('light', 'dark');
});

describe('hexColor', () => {
	it('reads any CSS colour the browser takes as #rrggbb', () => {
		expect(hexColor('#FF0000')).toBe('#ff0000');
		expect(hexColor('rgb(0, 128, 255)')).toBe('#0080ff');
		expect(hexColor('white')).toBe('#ffffff');
		expect(hexColor('oklch(62.8% 0.2577 29.23)')).toMatch(/^#[0-9a-f]{6}$/);
	});

	it('gives nothing for what is not a colour', () => {
		expect(hexColor('')).toBeUndefined();
		expect(hexColor('not-a-colour')).toBeUndefined();
		expect(hexColor('url(https://example.com/)')).toBeUndefined();
		expect(hexColor(undefined)).toBeUndefined();
	});
});

describe('tileScheme', () => {
	it('goes by the nearest light or dark mark, as Kit’s dark: does', () => {
		document.body.innerHTML = '<div class="dark"><p class="light"><span></span></p><b></b></div>';
		expect(tileScheme(document.querySelector('span')!)).toBe('light');
		expect(tileScheme(document.querySelector('b')!)).toBe('dark');
		document.documentElement.classList.add('light');
		expect(tileScheme(document.body)).toBe('light');
	});
});

describe('readTileTheme', () => {
	it('reads the scheme, the palette and the colours where the tile is', () => {
		document.documentElement.classList.add('dark');
		document.body.innerHTML =
			'<div class="atmo zinc pink bg-base-950 text-base-50"><div id="box"></div></div>';
		const theme = readTileTheme(document.getElementById('box')!);
		expect(theme.scheme).toBe('dark');
		expect(theme.accent).toBe(hexColor('oklch(65.6% 0.241 354.308)'));
		expect(theme.base).toBe(hexColor('oklch(55.2% 0.016 285.938)'));
		expect(theme.background).toBe(hexColor('oklch(14.1% 0.005 285.823)'));
		expect(theme.foreground).toBe(hexColor('oklch(98.5% 0 0)'));
	});
});

describe('cleanTileTheme', () => {
	it('keeps only a scheme and colours', () => {
		expect(
			cleanTileTheme({
				scheme: 'dark',
				accent: 'red',
				base: 'nonsense',
				extra: 'x'
			} as never)
		).toEqual({ scheme: 'dark', accent: '#ff0000' });
		expect(cleanTileTheme({})).toEqual({ scheme: 'light' });
	});
});
