/**
 * Popfeed's records for reviews and lists (`social.popfeed.feed.*`), as atmo.watch and Popfeed
 * write them. Films and shows share these collections with music, books and games.
 */

export const REVIEW_COLLECTION = 'social.popfeed.feed.review';
export const LIST_COLLECTION = 'social.popfeed.feed.list';
export const LIST_ITEM_COLLECTION = 'social.popfeed.feed.listItem';

/** Every kind of work Popfeed records. atmo.watch shows `movie` and `tv_show`. */
export type CreativeWorkType =
	| 'movie'
	| 'tv_show'
	| 'video_game'
	| 'album'
	| 'book'
	| 'book_series'
	| 'episode'
	| 'ep'
	| 'tv_season'
	| 'tv_episode'
	| 'track';

export type MainCreditRole =
	| 'director'
	| 'author'
	| 'artist'
	| 'showrunner'
	| 'lead_actor'
	| 'creator'
	| 'studio'
	| 'publisher'
	| 'developer'
	| 'performer'
	| 'network';

export type PopfeedBlob = {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
};

/** IDs of the work elsewhere. Films and shows have `tmdbId` (a number, as a string). */
export type PopfeedIdentifiers = {
	tmdbId?: string;
	tmdbTvSeriesId?: string;
	imdbId?: string;
	seasonNumber?: number;
	episodeNumber?: number;
	igdbId?: string;
	isbn10?: string;
	isbn13?: string;
	asin?: string;
	mbReleaseId?: string;
	parentMbReleaseId?: string;
	/** Deprecated. */
	mbId?: string;
	other?: string;
};

export type PopfeedFacet = {
	index: { byteStart: number; byteEnd: number };
	features: Array<
		| { $type: 'social.popfeed.richtext.facet#mention'; did: string }
		| { $type: 'social.popfeed.richtext.facet#link'; uri: string }
		| { $type: 'social.popfeed.richtext.facet#tag'; tag: string }
	>;
};

/** `social.popfeed.feed.review`: a rating, a review, or both, of one watch. */
export type PopfeedReview = {
	$type: typeof REVIEW_COLLECTION;
	identifiers: PopfeedIdentifiers;
	creativeWorkType: CreativeWorkType;
	/** 1–10, half stars; 0 means a review without a rating. */
	rating: number;
	/** When it was watched. */
	createdAt: string;
	title?: string;
	text?: string;
	facets?: PopfeedFacet[];
	containsSpoilers?: boolean;
	/** A rewatch. */
	isRevisit?: boolean;
	poster?: PopfeedBlob;
	/** Deprecated in favour of `poster`, still common. */
	posterUrl?: string;
	backdrop?: PopfeedBlob;
	backdropUrl?: string;
	releaseDate?: string;
	genres?: string[];
	tags?: string[];
	mainCredit?: string;
	mainCreditRole?: MainCreditRole;
	crossPosts?: { bluesky?: string; leaflet?: string };
};

/** `social.popfeed.feed.list`: a named list; its items are records of their own. */
export type PopfeedList = {
	$type: typeof LIST_COLLECTION;
	name: string;
	createdAt: string;
	description?: string;
	/** E.g. `watchlist`, `watched`, `favorites`; see `isWatchlist` and friends. */
	listType?: string;
	ordered?: boolean;
	/** Item URIs in the order they are shown. */
	itemOrder?: string[];
	tags?: string[];
};

export type PopfeedWatchedEpisode = {
	seasonNumber: number;
	episodeNumber: number;
	tmdbId?: string;
};

/** `social.popfeed.feed.listItem`: one work in a list (`listUri`). */
export type PopfeedListItem = {
	$type: typeof LIST_ITEM_COLLECTION;
	identifiers: PopfeedIdentifiers;
	creativeWorkType: CreativeWorkType;
	addedAt: string;
	listUri: string;
	listType?: string;
	title?: string;
	description?: string;
	poster?: PopfeedBlob;
	posterUrl?: string;
	backdrop?: PopfeedBlob;
	backdropUrl?: string;
	releaseDate?: string;
	genres?: string[];
	mainCredit?: string;
	mainCreditRole?: MainCreditRole;
	status?: '#finished' | '#in_progress' | '#backlog' | '#abandoned' | (string & {});
	startedAt?: string;
	completedAt?: string;
	watchedEpisodes?: PopfeedWatchedEpisode[];
	/** Deprecated. */
	position?: number;
};
