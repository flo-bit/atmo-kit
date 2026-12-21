import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import PosterArt from '../../lib/events/thumbnails/EventCoverArt.svelte';
import {
	eventCoverDesigns as styles,
	automaticCover
} from '../../lib/events/thumbnails/designs.js';
import { posterType } from '../../lib/events/thumbnails/poster-type.js';

describe('poster type', () => {
	it.each(styles)('server renders %s with malformed public names', (variant) => {
		for (const name of [undefined, null, 123, {}]) {
			const { body } = render(PosterArt, {
				props: { design: variant, seed: 'at://host/event/key', name }
			});
			expect(body).toContain('<svg');
			expect(body).not.toContain('textLength');
		}
	});

	it('never puts event details into automatic uploads', () => {
		for (let seed = 0; seed < 4; seed++) {
			const { body } = render(PosterArt, {
				props: { design: automaticCover(seed), seed, name: 'Secret meeting', date: 'SAT, JAN 9' }
			});
			expect(body).not.toContain('Secret');
			expect(body).not.toContain('JAN');
		}
	});

	it('keeps the Swiss title above the sunburst at y=158', () => {
		const event = {
			uri: 'at://host/event/key',
			startsAt: '2027-01-07T10:00:00Z',
			name: 'Lexicon Community Monthly Meeting - January 2027'
		};
		const { body } = render(PosterArt, {
			props: { design: 'swiss', seed: event.uri, name: event.name }
		});
		const size = Number(body.match(/font-size="(\d+)"/)?.[1]);
		const baselines = Array.from(body.matchAll(/<text [^>]*y="([\d.]+)" textLength/g), (m) =>
			Number(m[1])
		);
		expect(baselines.length).toBeGreaterThan(0);
		expect(Math.max(...baselines) + size * 0.25).toBeLessThan(158);
	});

	it('imports and fits Unicode code points when Segmenter is unavailable', async () => {
		vi.resetModules();
		vi.stubGlobal('Intl', Object.create(Intl, { Segmenter: { value: undefined } }));
		try {
			const { posterType } = await import('../../lib/events/thumbnails/poster-type.js');
			const { lines } = posterType('🎤'.repeat(30), 162, 108);
			expect(lines.map((line) => line.text).join('')).toEqual('🎤'.repeat(30));
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('keeps curly punctuation and alphabetic scripts at Latin proportions', () => {
		const ticket = (name: string) => posterType(name, 162, 108);
		expect(ticket('Florian’s Winter Party').size).toBe(ticket("Florian's Winter Party").size);
		expect(ticket('разработчиков Москва').lines.map((l) => l.text)).toEqual([
			'разработчиков',
			'Москва'
		]);
		expect(ticket('Ελληνική βραδιά μουσικής').size).toBeGreaterThan(24);
		for (const name of ['Jazz ★ Club', 'Москва', 'Ελληνική', 'Jazz – Live']) {
			const { step, size } = ticket(name);
			expect(step).toBeLessThan(size);
		}
	});

	it.each([
		'A',
		'東京で音楽を楽しむ週末のコンサート',
		'Café 👩🏾‍🎤 & Friends',
		'لقاء الموسيقى',
		'Get Active Again: A 75-Minute Basketball Program'
	])('fits %s into the ticket', (title) => {
		const { lines, step } = posterType(title, 162, 108);
		expect(lines.length * step).toBeLessThanOrEqual(108);
		expect(lines.every((line) => line.width <= 162)).toBe(true);
		expect(
			lines
				.map((line) => line.text)
				.join('')
				.replaceAll(' ', '')
		).toEqual(title.replaceAll(' ', ''));
	});

	it('truncates a long unbroken title only between graphemes', () => {
		const { lines } = posterType('👩🏾‍🎤'.repeat(200), 162, 108);
		expect(lines.at(-1)?.text).toMatch(/…$/);
		for (const line of lines) expect(line.text).toMatch(/^(👩🏾‍🎤)+…?$/u);
	});
});
