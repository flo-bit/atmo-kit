import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { AtmosphereLogo, atmoWatch, bluesky, cartridge, germ, mu } from '../lib/logos.js';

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
	it('retains the original when no mono variant exists and supports decorative use', () => {
		const { body } = render(AtmosphereLogo, { props: { logo: atmoWatch, mono: true, alt: '' } });
		expect(body).toContain(atmoWatch.src);
		expect(body).toContain('alt=""');
		expect(
			render(AtmosphereLogo, { props: { logo: bluesky, mono: true, alt: '' } }).body
		).toContain('aria-hidden="true"');
	});
	it('never invents a mark for an unknown brand', () => {
		expect(render(AtmosphereLogo, { props: { logo: undefined } }).body).not.toMatch(
			/<img|<span|<svg/
		);
	});
});
