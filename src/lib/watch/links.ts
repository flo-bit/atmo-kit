import { isActorIdentifier, isDid, isRecordKey } from '@atcute/lexicons/syntax';
import { mediaCanonicalPath, parseMediaRouteKind, parseTmdbId } from './media.js';
import { LIST_COLLECTION, REVIEW_COLLECTION } from './records.js';
import type { MediaIdentity, MediaSummary, WatchActor } from './types.js';

export const WATCH_ORIGIN = 'https://atmo.watch';

/** Popfeed's sites. A review there is `/review/<at-URI>`. */
const POPFEED_ORIGINS = ['https://popfeed.social', 'https://film.popfeed.social'];

/** A review by its author (DID or handle) and record key. */
export type ReviewRef = { actor: string; rkey: string };

export type WatchLink =
	| ({ kind: 'review' } & ReviewRef)
	| ({ kind: 'list' } & ReviewRef)
	| ({ kind: 'media' } & MediaIdentity);

/** Handles in any case name the same account; DIDs are kept as they are. */
function actorOf(value: string): string | undefined {
	let actor: string;
	try {
		actor = decodeURIComponent(value);
	} catch {
		return undefined;
	}
	if (!isActorIdentifier(actor)) return undefined;
	return isDid(actor) ? actor : actor.toLowerCase();
}

function urlOf(value: string | URL): URL | undefined {
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}

/**
 * The review, title or list an atmo.watch link points to: `/profile/<actor>/review/<rkey>`,
 * `/movie/<id-slug>`, `/tv/<id-slug>` or `/profile/<actor>/list/<rkey>`. Only links to `origins`
 * (atmo.watch by default) count; null for anything else.
 */
export function parseWatchLink(
	value: string | URL,
	origins: readonly string[] = [WATCH_ORIGIN]
): WatchLink | null {
	const url = urlOf(value);
	if (!url || !origins.some((origin) => urlOf(origin)?.origin === url.origin)) return null;
	const parts = url.pathname.replace(/\/$/, '').split('/').slice(1);
	if (
		parts.length === 4 &&
		parts[0] === 'profile' &&
		(parts[2] === 'review' || parts[2] === 'list')
	) {
		const actor = actorOf(parts[1]);
		if (!actor || !isRecordKey(parts[3])) return null;
		return { kind: parts[2], actor, rkey: parts[3] };
	}
	if (parts.length === 2) {
		const creativeWorkType = parseMediaRouteKind(parts[0]);
		const tmdbId = parseTmdbId(parts[1]);
		if (creativeWorkType && tmdbId) return { kind: 'media', creativeWorkType, tmdbId };
	}
	return null;
}

/** A review's at-URI (`at://<actor>/social.popfeed.feed.review/<rkey>`) in parts, or null. */
export function parseReviewUri(uri: string): ReviewRef | null {
	const match = /^at:\/\/([^/?#]+)\/([^/?#]+)\/([^/?#]+)$/.exec(uri);
	if (!match || match[2] !== REVIEW_COLLECTION) return null;
	const actor = actorOf(match[1]);
	return actor && isRecordKey(match[3]) ? { actor, rkey: match[3] } : null;
}

/** A review on Popfeed's sites: `https://popfeed.social/review/at://<did>/social.popfeed.feed.review/<rkey>`. */
function parsePopfeedReview(url: URL): ReviewRef | null {
	if (!POPFEED_ORIGINS.includes(url.origin) || !url.pathname.startsWith('/review/')) return null;
	let rest: string;
	try {
		rest = decodeURIComponent(url.pathname.slice('/review/'.length)).replace(/\/$/, '');
	} catch {
		return null;
	}
	// Some places collapse the double slash after `at:`.
	return parseReviewUri(rest.replace(/^at:\/+/, 'at://'));
}

/**
 * A review, wherever it is linked: on atmo.watch (`origins`), on Popfeed, or by its at-URI.
 * Syntax only; nothing is fetched.
 */
export function parseReviewLink(
	value: string | URL,
	origins: readonly string[] = [WATCH_ORIGIN]
): ReviewRef | null {
	if (typeof value === 'string' && value.startsWith('at://')) return parseReviewUri(value);
	const url = urlOf(value);
	if (!url) return null;
	const link = parseWatchLink(url, origins);
	if (link?.kind === 'review') return { actor: link.actor, rkey: link.rkey };
	return parsePopfeedReview(url);
}

/** Where the cards lead. `watchLinks()` gives atmo.watch's pages. */
export type WatchLinks = {
	/** A film's or show's page. */
	media: (media: Pick<MediaSummary, 'creativeWorkType' | 'tmdbId' | 'title'>) => string;
	/** A person's profile. */
	profile: (actor: Pick<WatchActor, 'did' | 'handle'>) => string;
	/** A review's page; undefined when `uri` is not a review's. */
	review: (review: {
		uri: string;
		author: Pick<WatchActor, 'did' | 'handle'>;
	}) => string | undefined;
	/** A list's page. */
	list: (list: { rkey: string; author: Pick<WatchActor, 'did' | 'handle'> }) => string;
};

/**
 * atmo.watch's pages at `origin`: `https://atmo.watch` by default, or `''` for paths, inside
 * atmo.watch itself.
 */
export function watchLinks(origin: string = WATCH_ORIGIN): WatchLinks {
	const base = origin.replace(/\/+$/, '');
	const profile = (actor: Pick<WatchActor, 'did'>) =>
		`${base}/profile/${encodeURIComponent(actor.did).replaceAll('%3A', ':')}`;
	return {
		media: (media) => `${base}${mediaCanonicalPath(media)}`,
		profile,
		review: (review) => {
			const match = /^at:\/\/[^/]+\/([^/]+)\/([^/]+)$/.exec(review.uri);
			if (!match || match[1] !== REVIEW_COLLECTION || !isRecordKey(match[2])) return undefined;
			return `${profile(review.author)}/review/${match[2]}`;
		},
		list: (list) => `${profile(list.author)}/list/${encodeURIComponent(list.rkey)}`
	};
}

/** `links` over atmo.watch's pages: the app's own where it gives them. */
export function withWatchLinks(links: Partial<WatchLinks> | undefined): WatchLinks {
	return links ? { ...watchLinks(), ...links } : watchLinks();
}

/**
 * A link within the app (a path) stays in the tab; another site's opens in a new one.
 * `nofollow` marks links search engines should not follow.
 */
export function linkTarget(
	href: string | undefined,
	nofollow = false
): { target?: '_blank'; rel?: string } {
	const local = !href || /^\/(?!\/)/.test(href);
	const rel = [!local && 'noopener noreferrer', nofollow && 'nofollow'].filter(Boolean).join(' ');
	return { target: local ? undefined : '_blank', rel: rel || undefined };
}

/** A list's at-URI. */
export function listUri(did: string, rkey: string) {
	return `at://${did}/${LIST_COLLECTION}/${rkey}`;
}

/** A review's at-URI. */
export function reviewUri(did: string, rkey: string) {
	return `at://${did}/${REVIEW_COLLECTION}/${rkey}`;
}
