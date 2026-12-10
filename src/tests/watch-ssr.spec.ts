import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { watchLinks, type MediaSummary } from '../lib/watch-data.js';
import PosterCard from '../lib/watch/PosterCard.svelte';
import PosterGrid from '../lib/watch/PosterGrid.svelte';
import ReviewCard from '../lib/watch/ReviewCard.svelte';

const item: MediaSummary = {
	tmdbId: 123,
	creativeWorkType: 'movie',
	title: 'Example',
	poster: null
};
const links = watchLinks('');

// From atmo.watch's catalog link tests.
describe('selective catalog link hints', () => {
	it.each([true, false])(
		'marks both card layouts nofollow when requested (showTitle=%s)',
		(showTitle) => {
			const { body } = render(PosterCard, { props: { item, showTitle, nofollow: true, links } });
			expect(body).toContain('rel="nofollow"');
			expect(body).toContain('href="/movie/123-example"');
		}
	);

	it('does not mark community/discovery cards nofollow by default', () => {
		const { body } = render(PosterCard, { props: { item, links } });
		expect(body).not.toContain('nofollow');
		expect(body).not.toContain('target=');
	});

	it('propagates nofollow through grids only when requested', () => {
		const nofollow = render(PosterGrid, { props: { items: [item], nofollow: true, links } }).body;
		const normal = render(PosterGrid, { props: { items: [item], links } }).body;
		expect(nofollow).toContain('rel="nofollow"');
		expect(normal).not.toContain('nofollow');
	});

	it('opens atmo.watch in a new tab from another app', () => {
		const { body } = render(PosterCard, { props: { item, nofollow: true } });
		expect(body).toContain('href="https://atmo.watch/movie/123-example"');
		expect(body).toContain('target="_blank"');
		expect(body).toContain('rel="noopener noreferrer nofollow"');
	});
});

it('renders a review on the server with its text escaped', () => {
	const { body } = render(ReviewCard, {
		props: {
			review: {
				uri: 'at://did:plc:a/social.popfeed.feed.review/r1',
				createdAt: '2026-12-01T00:00:00.000Z',
				author: { did: 'did:plc:a', handle: 'a.test', displayName: '<b>Ada</b>' },
				media: { ...item, title: '<script>x</script>' },
				rating: 7,
				isRevisit: true,
				text: '<img src=x onerror=alert(1)>',
				containsSpoilers: false,
				likeCount: 2,
				commentCount: 1
			}
		}
	});
	expect(body).not.toMatch(/<(script|img src=x|b>)/);
	expect(body).toContain('aria-label="7 out of 10, 3.5 out of 5 stars"');
	expect(body).toContain('href="https://atmo.watch/profile/did:plc:a/review/r1"');
	expect(body).toContain('2 likes');
});
