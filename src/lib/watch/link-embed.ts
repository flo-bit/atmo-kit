import type { LinkEmbed, LinkEmbedLoadOptions } from '../embeds/types.js';
import { parseReviewLink, parseReviewUri, WATCH_ORIGIN, type ReviewRef } from './links.js';
import { loadAtmoWatchReview } from './reviews.js';
import type { ReviewCardModel } from './types.js';

export type ReviewLinkEmbedRef = ReviewRef & {
	/** Where the card leads. */
	href: string;
	load: (ref: ReviewRef, options: LinkEmbedLoadOptions) => Promise<ReviewCardModel | null>;
};

export type ReviewLinkEmbedOptions = {
	/** Where the card leads. Defaults to the review on atmo.watch. */
	href?: (review: ReviewRef) => string;
	/**
	 * Reads the review. Defaults to `loadAtmoWatchReview`: atmo.watch's public index, with the
	 * AppView's moderation. Resolve to null when there is none to show. Viewers' browsers call it
	 * as soon as a card is shown, so it must never contact servers the review's author controls,
	 * such as their PDS: those could log everyone who saw the link. `loadWatchReview` reads the
	 * PDS, for the app's own server.
	 */
	load?: ReviewLinkEmbedRef['load'];
	/** Where atmo.watch is. Defaults to `https://atmo.watch`. */
	origins?: readonly string[];
};

// One function for every such embed, so that its component is loaded once.
const load = () => import('./ReviewLinkEmbed.svelte');

/**
 * Reviews of films and shows as cards: links to a review on atmo.watch or Popfeed, and a line
 * that is nothing but a review's at-URI (`at://<did>/social.popfeed.feed.review/<rkey>`).
 * The card shows the poster, title, year, stars, the start of the text (spoilers covered)
 * and the author, and leads to the review on atmo.watch. Until it has loaded, and when there is
 * nothing to show, the link stays an ordinary link.
 */
export function watchReviewLinkEmbed(
	options: ReviewLinkEmbedOptions = {}
): LinkEmbed<ReviewLinkEmbedRef, ReviewCardModel> {
	const origins = options.origins ?? [WATCH_ORIGIN];
	const home = (origins[0] ?? WATCH_ORIGIN).replace(/\/+$/, '');
	const ref = (review: ReviewRef | null): ReviewLinkEmbedRef | null =>
		review && {
			...review,
			href: options.href?.(review) ?? `${home}/profile/${review.actor}/review/${review.rkey}`,
			load: options.load ?? loadAtmoWatchReview
		};
	return {
		id: 'watch-review',
		label: 'review',
		match: (url) => ref(parseReviewLink(url, origins)),
		matchAtUri: ({ uri }) => ref(parseReviewUri(uri)),
		load,
		data: (review, loadOptions) => review.load(review, loadOptions)
	};
}
