import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { AtmosphereLogo, atmoWatch, cartridge, germ, mu } from '../lib/logos.js';
import * as logos from '../lib/logos-data.js';

describe('AtmosphereLogo SSR', () => {
	it('keeps graphics isolated and labels the original by default', () => {
		const { body } = render(AtmosphereLogo, { props: { logo: cartridge, size: 32 } });
		expect(body).toContain(cartridge.src);
		expect(body).toContain('alt="Cartridge"');
		expect(body).toContain('width="32"');
		expect(body).not.toContain('<svg');
	});
	it('uses a currentColor mask for mono, including mono-only brands', () => {
		const { body } = render(AtmosphereLogo, { props: { logo: mu, mono: true, alt: 'Mu app' } });
		expect(body).toContain('aria-label="Mu app"');
		expect(body).toContain('mask-image');
		expect(body).toContain(mu.mono);
		expect(render(AtmosphereLogo, { props: { logo: germ } }).body).toContain('mask-image');
	});
	it('renders every monochrome mark as a decorative mask, never the color image', () => {
		for (const logo of Object.values(logos)) {
			const { body } = render(AtmosphereLogo, { props: { logo, mono: true, alt: '' } });
			expect(body).toContain('aria-hidden="true"');
			expect(body).toContain('mask-image');
			expect(body).toContain(logo.mono);
			expect(body).not.toContain('<img');
		}
	});
	it('keeps the original tile for decorative color use', () => {
		const { body } = render(AtmosphereLogo, { props: { logo: atmoWatch, alt: '' } });
		expect(body).toContain(atmoWatch.src);
		expect(body).toContain('alt=""');
	});
	it('never invents a mark for an unknown brand', () => {
		expect(render(AtmosphereLogo, { props: { logo: undefined } }).body).not.toMatch(
			/<img|<span|<svg/
		);
	});
});
