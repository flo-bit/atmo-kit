/** What the watch components show. Apps build these from records, an index or fixtures. */

/** The kinds of work atmo.watch shows. */
export type SupportedCreativeWorkType = 'movie' | 'tv_show';

/** A picture: a TMDB path (sized when shown), or a full URL. */
export type MediaImage = { source: 'tmdb'; path: string } | { source: 'remote'; url: string };

/** A film or show, by its TMDB id. */
export type MediaIdentity = {
	creativeWorkType: SupportedCreativeWorkType;
	tmdbId: number;
};

export type MediaSummary = MediaIdentity & {
	title: string;
	poster: MediaImage | null;
	/** Release year, when known; shown on a placeholder without a poster. */
	year?: string | null;
};

/** A person, as the cards show them. */
export type WatchActor = {
	did: string;
	/** Their handle, or their DID when it has none that works. */
	handle: string;
	displayName?: string;
	avatarUrl?: string;
};

export type ReviewCardModel = {
	uri: string;
	/** When it was watched. */
	createdAt: string;
	author: WatchActor;
	media: MediaSummary;
	/** 1–10, or 0 for a written review without a rating. */
	rating: number;
	isRevisit: boolean;
	text: string;
	containsSpoilers: boolean;
	likeCount: number;
	commentCount: number;
	/** The viewer's like of this review, when they liked it. */
	viewerLikeUri?: string | null;
};

export type MediaListModel = {
	uri: string;
	rkey: string;
	author: WatchActor;
	name: string;
	description: string;
	listType?: string;
	ordered: boolean;
	createdAt: string;
	itemCount: number;
	/** The first few items, shown as small posters. */
	previewItems: MediaSummary[];
};
