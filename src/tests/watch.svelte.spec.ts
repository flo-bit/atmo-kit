import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../routes/layout.css';
import LinkEmbed from '../lib/components/LinkEmbed.svelte';
import type { MediaSummary, ReviewCardModel } from '../lib/watch-data.js';
import { watchLinks, watchReviewLinkEmbed, type ReviewLikes } from '../lib/watch.js';
import PosterCard from '../lib/watch/PosterCard.svelte';
import ReviewCard from '../lib/watch/ReviewCard.svelte';
import WatchActionsFixture from './WatchActionsFixture.svelte';

const picture =
	'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%222%22 height=%223%22/%3E';
const text = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a long review.`).join('\n');

const review: ReviewCardModel = {
	uri: 'at://did:plc:a/social.popfeed.feed.review/r1',
	createdAt: '2026-12-01T00:00:00.000Z',
	author: { did: 'did:plc:a', handle: 'a.test' },
	media: { tmdbId: 1, creativeWorkType: 'movie', title: 'Film', poster: null },
	rating: 8,
	isRevisit: false,
	text,
	containsSpoilers: true,
	likeCount: 0,
	commentCount: 0
};
const plain = { ...review, text: 'Good.', containsSpoilers: false, likeCount: 1 };
const stars = () => page.getByRole('img', { name: /out of 10/ });

describe('ReviewCard', () => {
	// From atmo.watch.
	it('hides a long spoiler behind a short block and reveals it from the keyboard', async () => {
		await page.viewport(1280, 800);
		render(ReviewCard, { review });

		const reveal = page.getByRole('button', { name: /This review may contain spoilers/ });
		await expect.element(reveal).toBeVisible();
		const block = reveal.element().parentElement!;
		expect(block.getBoundingClientRect().height).toBeLessThanOrEqual(88);
		expect(page.getByText('Line 40 of a long review.', { exact: false }).element()).toHaveAttribute(
			'aria-hidden',
			'true'
		);

		(reveal.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(reveal).not.toBeInTheDocument();
		const paragraph = page.getByText('Line 40 of a long review.', { exact: false });
		await expect.element(paragraph).toBeVisible();
		expect(paragraph.element().getAttribute('aria-hidden')).toBe('false');
	});

	it('opens the full review from the spoiler cover when the app can', async () => {
		const onopen = vi.fn();
		render(ReviewCard, { review, onopen });
		await page.getByRole('button', { name: /Click to open review/ }).click();
		expect(onopen).toHaveBeenCalledOnce();
		await expect
			.element(page.getByRole('button', { name: /This review may contain spoilers/ }))
			.toBeVisible();
	});

	it('shows no stars for a review without a rating, and large stars for a rating alone', async () => {
		const { rerender } = render(ReviewCard, { review: { ...plain, rating: 0 } });
		await expect.element(page.getByText('Good.')).toBeVisible();
		expect(stars().elements()).toHaveLength(0);

		await rerender({ review: { ...plain, rating: 7, text: '' } });
		await expect.element(stars()).toHaveAccessibleName('7 out of 10, 3.5 out of 5 stars');
		expect(page.getByRole('link', { name: /comments on this review/ }).elements()).toHaveLength(0);
	});

	it('shows the like count only, without liking', async () => {
		const { rerender } = render(ReviewCard, { review: plain, viewerDid: 'did:plc:me' });
		await expect.element(page.getByText('1 like', { exact: true })).toBeInTheDocument();
		expect(page.getByRole('button').elements()).toHaveLength(0);

		await rerender({ review: { ...plain, likeCount: 0 } });
		await expect.element(page.getByText('1 like', { exact: true })).not.toBeInTheDocument();
		expect(page.getByText(/likes?$/).elements()).toHaveLength(0);
	});

	it('likes at once, takes the like back, and undoes a failed write', async () => {
		let finish: (value: { uri: string }) => void = () => {};
		const likes: ReviewLikes = {
			like: vi.fn(() => new Promise<{ uri: string }>((resolve) => (finish = resolve))),
			unlike: vi.fn(async () => {})
		};
		render(ReviewCard, { review: plain, viewerDid: 'did:plc:me', likes });
		const like = page.getByRole('button', { name: /like this review/i });
		await expect.element(like).toHaveAccessibleName('Like this review, 1 like');

		await like.click();
		await expect.element(like).toHaveAttribute('aria-pressed', 'true');
		await expect.element(like).toHaveAccessibleName('Unlike this review, 2 likes');
		await expect.element(like).toBeDisabled();
		expect(likes.like).toHaveBeenCalledWith(plain);
		finish({ uri: 'at://did:plc:me/social.popfeed.feed.like/l1' });
		await expect.element(like).toBeEnabled();

		await like.click();
		await expect.element(like).toHaveAccessibleName('Like this review, 1 like');
		expect(likes.unlike).toHaveBeenCalledWith(plain, 'at://did:plc:me/social.popfeed.feed.like/l1');

		likes.like = vi.fn(async () => {
			throw new Error('Could not like the review.');
		});
		await like.click();
		await expect.element(page.getByRole('status')).toHaveTextContent('Could not like the review.');
		await expect.element(like).toHaveAttribute('aria-pressed', 'false');
		await expect.element(like).toHaveAccessibleName('Like this review, 1 like');
	});

	it('asks a signed-out viewer to sign in instead of liking', async () => {
		const likes: ReviewLikes = { like: vi.fn(), unlike: vi.fn() };
		const onsignin = vi.fn();
		render(ReviewCard, { review: plain, likes, onsignin });
		await page.getByRole('button', { name: /like this review/i }).click();
		expect(onsignin).toHaveBeenCalledOnce();
		expect(likes.like).not.toHaveBeenCalled();
	});

	// From atmo.watch.
	it('drops the viewer’s like when they sign out', async () => {
		const likes: ReviewLikes = { like: vi.fn(), unlike: vi.fn() };
		const { rerender } = render(ReviewCard, {
			review: { ...plain, viewerLikeUri: 'at://did:plc:me/social.popfeed.feed.like/l1' },
			viewerDid: 'did:plc:me',
			likes
		});
		const like = page.getByRole('button', { name: /like this review/i });
		await expect.element(like).toHaveAttribute('aria-pressed', 'true');

		// The same review card, reused by the page once its data loads signed out.
		await rerender({ viewerDid: null });
		await expect.element(like).toHaveAttribute('aria-pressed', 'false');
		await expect.element(like).toHaveAccessibleName('Like this review, 1 like');
	});

	it('leads to atmo.watch in a new tab, or where the app says', async () => {
		const { rerender } = render(ReviewCard, { review: plain });
		const title = page.getByRole('link', { name: 'Film', exact: true }).first();
		await expect.element(title).toHaveAttribute('href', 'https://atmo.watch/movie/1-film');
		await expect.element(title).toHaveAttribute('target', '_blank');
		await expect
			.element(page.getByRole('link', { name: /comments on this review/ }))
			.toHaveAttribute('href', 'https://atmo.watch/profile/did:plc:a/review/r1');

		await rerender({ links: watchLinks('') });
		await expect.element(title).toHaveAttribute('href', '/movie/1-film');
		expect(title.element().hasAttribute('target')).toBe(false);
		await rerender({ links: { profile: () => '/people/a' } });
		await expect
			.element(page.getByRole('link', { name: /a\.test/ }))
			.toHaveAttribute('href', '/people/a');
	});
});

describe('PosterCard', () => {
	// From atmo.watch.
	it('shows the title and year in a poster-shaped placeholder without a poster', async () => {
		render(PosterCard, {
			item: {
				creativeWorkType: 'movie',
				tmdbId: 1,
				title: 'Paris, Texas',
				poster: null,
				year: '1984'
			},
			showTitle: false
		});
		const tile = page.getByText('Paris, Texas');
		await expect.element(tile).toBeVisible();
		await expect.element(page.getByText('1984')).toBeVisible();
		expect(page.getByRole('img').elements()).toHaveLength(0);

		const box = tile.element().closest('.aspect-2\\/3')!.getBoundingClientRect();
		expect(box.height / box.width).toBeCloseTo(1.5, 1);
	});

	// From atmo.watch.
	it('keeps 2:3 when the card is narrow, as in the favourites row on a phone', async () => {
		const { container } = render(PosterCard, {
			item: {
				creativeWorkType: 'movie',
				tmdbId: 2,
				title: 'Her',
				poster: { source: 'remote', url: picture },
				year: '2013'
			},
			showTitle: false
		});
		(container as HTMLElement).style.width = '80px';
		const box = page
			.getByRole('img', { name: 'Poster for Her' })
			.element()
			.parentElement!.getBoundingClientRect();
		expect(box.width).toBeCloseTo(80, 0);
		expect(box.height).toBeCloseTo(120, 0);
	});

	it('marks links nofollow on request and sizes TMDB posters', async () => {
		const item: MediaSummary = {
			creativeWorkType: 'tv_show',
			tmdbId: 3,
			title: 'Show',
			poster: { source: 'tmdb', path: '/s.jpg' }
		};
		render(PosterCard, { item, nofollow: true, links: watchLinks('') });
		const link = page.getByRole('link', { name: 'Show' });
		await expect.element(link).toHaveAttribute('href', '/tv/3-show');
		await expect.element(link).toHaveAttribute('rel', 'nofollow');
		expect(page.getByRole('img', { name: 'Poster for Show' }).element()).toHaveAttribute(
			'src',
			'https://image.tmdb.org/t/p/w342/s.jpg'
		);
	});

	it('lets the app wrap posters in its own actions', async () => {
		render(WatchActionsFixture, { item: plain.media, review: plain });
		await expect
			.element(page.getByTestId('poster-actions').getByRole('link', { name: 'Film' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByTestId('review-poster-actions').getByRole('link', { name: 'Film' }))
			.toBeInTheDocument();
		expect(page.getByTestId('poster-actions').element()).toHaveAttribute('data-title', 'Film');
	});
});

describe('review link embed', () => {
	const url = 'https://atmo.watch/profile/a.test/review/r1';
	const shown: ReviewCardModel = {
		...review,
		author: { did: 'did:plc:a', handle: 'a.test', displayName: 'Ada' },
		media: {
			...review.media,
			title: 'Film',
			year: '1999',
			poster: { source: 'remote', url: picture }
		},
		text: 'The ending is a dream.'
	};

	it('shows the review as a card that leads to it, spoilers covered', async () => {
		const load = vi.fn(async () => shown);
		render(LinkEmbed, { url, embeds: [watchReviewLinkEmbed({ load })] });
		const link = page.getByRole('link', { name: /Film/ });
		await expect.element(link).toHaveAttribute('href', url);
		await expect.element(link).toHaveAttribute('target', '_blank');
		await expect.element(link).toHaveTextContent('Film 1999');
		await expect.element(stars()).toHaveAccessibleName('8 out of 10, 4 out of 5 stars');
		await expect.element(page.getByText('Ada')).toBeVisible();
		expect(load).toHaveBeenCalledWith(
			{ actor: 'a.test', rkey: 'r1' },
			expect.objectContaining({ signal: expect.any(AbortSignal) })
		);
		const text = page.getByText('The ending is a dream.');
		await expect.element(text).toHaveAttribute('aria-hidden', 'true');
		await page.getByRole('button', { name: 'This review may contain spoilers' }).click();
		await expect.element(text).toHaveAttribute('aria-hidden', 'false');
	});

	it('stays an ordinary link while loading and when there is nothing to show', async () => {
		let answer: (value: ReviewCardModel | null) => void = () => {};
		render(LinkEmbed, {
			url,
			embeds: [watchReviewLinkEmbed({ load: () => new Promise((resolve) => (answer = resolve)) })]
		});
		const link = page.getByRole('link', { name: url });
		await expect.element(link).toBeVisible();
		answer(null);
		await expect.element(link).toBeVisible();
		expect(stars().elements()).toHaveLength(0);
	});

	it('stays a link when reading fails', async () => {
		render(LinkEmbed, {
			url,
			embeds: [watchReviewLinkEmbed({ load: async () => Promise.reject(new Error('down')) })]
		});
		await expect.element(page.getByRole('link', { name: url })).toBeVisible();
	});
});
