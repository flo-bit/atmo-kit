import { describe, expect, it } from 'vitest';
import {
	appLinkUri,
	fallback,
	freeId,
	imageSource,
	itemsBinding,
	listNode,
	palette,
	query,
	toColor,
	toUri,
	validateRecord
} from '../lib/page/index.js';

const site = 'at://did:plc:alice/page.atmo.site/self';

describe('builders', () => {
	it('keeps only safe link schemes', () => {
		expect(toUri('example.com/a')).toBe('https://example.com/a');
		expect(toUri('mailto:a@b.example')).toBe('mailto:a@b.example');
		for (const uri of ['javascript:alert(1)', 'data:text/html,x', 'localhost', ' ', 7]) {
			expect(toUri(uri), String(uri)).toBeUndefined();
		}
		expect(fallback('Hi', 'javascript:alert(1)')).toEqual({ title: 'Hi' });
		expect(imageSource('data:image/png;base64,AA')).toBe('data:image/png;base64,AA');
		expect(imageSource('data:image/x-icon;base64,AA')).toBeUndefined();
	});

	it('accepts app links and leaves web links to toUri', () => {
		expect(appLinkUri('bitchat://geohash/c23nbgc')).toBe('bitchat://geohash/c23nbgc');
		expect(appLinkUri('steam://run/1')).toBe('steam://run/1');
		expect(appLinkUri('spotify://track/abc?si=1#t=2')).toBe('spotify://track/abc?si=1#t=2');
		expect(appLinkUri(' bitchat://geohash/c23nbgc')).toBeUndefined();
		expect(appLinkUri('https://example.com')).toBeUndefined();
		expect(appLinkUri('mailto:a@example.com')).toBeUndefined();
		expect(appLinkUri('app://host/%6Aavascript%3Aalert(1)')).toBeUndefined();
	});

	it('builds list nodes that validate', () => {
		const feed = query('app.bsky.feed.getAuthorFeed', { actor: 'x', limit: 5, filter: undefined });
		const node = { id: 'posts', ...listNode(feed, itemsBinding('feed', 'post'), 5) };
		expect(node.generatedChildren).toEqual({
			input: 'main',
			binding: { $type: 'page.atmo.binding#items', path: 'feed', view: 'post' },
			maxItems: 5
		});
		expect(feed.source.params).toEqual({ actor: 'x', limit: 5 });
		expect(validateRecord({ $type: 'page.atmo.page', site, sections: [node] })).toEqual([]);
	});

	it('finds a free node id', () => {
		const page = { sections: [{ id: 'grid', children: [{ id: 'grid-2' }] }, { id: 'text' }] };
		expect(freeId(page, 'list')).toBe('list');
		expect(freeId(page, 'grid')).toBe('grid-3');
		expect(freeId({}, 'grid')).toBe('grid');
	});
});

describe('toColor', () => {
	it('stores palette names with their seed, hex values as RGB', () => {
		expect(toColor('pink')).toEqual({ ...palette.pink, name: 'pink' });
		expect(toColor('#ff0080')).toEqual({ r: 255, g: 0, b: 128 });
		expect(toColor('ff0080')).toEqual({ r: 255, g: 0, b: 128 });
		for (const value of ['#fff', 'url(x)', 'rgb(1,2,3)', 7, undefined]) {
			expect(toColor(value), String(value)).toBeUndefined();
		}
	});
});
