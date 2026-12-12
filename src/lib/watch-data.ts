/**
 * Films and shows on atmo.watch, with Popfeed's records: record types, view types, ratings,
 * list kinds, image URLs, links and reading a review. No Svelte or CSS, so it is safe on the
 * server. Apps own sessions, indexes, TMDB access and writing.
 */
export { configureAtproto } from './events/atproto-helpers.js';
export type * from './watch/records.js';
export { LIST_COLLECTION, LIST_ITEM_COLLECTION, REVIEW_COLLECTION } from './watch/records.js';
export type * from './watch/types.js';
export * from './watch/likes.js';
export {
	buildListItemRecord,
	buildReviewRecord,
	isWatchedMarker,
	watchedItemDates,
	type LogInput,
	type LogMedia,
	type LogMetadata
} from './watch/log-records.js';
export {
	planRating,
	planWatchlist,
	resolveWatchlist,
	type RatingPlan,
	type WatchlistPlan,
	type WatchRecord
} from './watch/writes.js';
export {
	accountHandle,
	handleLabel,
	isSupportedCreativeWorkType,
	mediaCanonicalPath,
	mediaIdentityOf,
	mediaKey,
	parseMediaRouteKind,
	parseTmdbId,
	slugify,
	supportedCreativeWorkType,
	toMediaRouteKind,
	yearOf
} from './watch/media.js';
export {
	MAX_RATING,
	normalizeRating,
	ratingLabel,
	ratingStars,
	starText
} from './watch/ratings.js';
export {
	FAVORITE_SLOTS,
	FAVORITES_LIST_NAME,
	FAVORITES_LIST_TYPE,
	defaultWatchedListName,
	isFavoritesList,
	isWatchedList,
	isWatchlist,
	mergeItemOrder,
	pickFavoritesList,
	planFavorites,
	type FavoriteItem,
	type FavoritesPlan
} from './watch/lists.js';
export {
	TMDB_IMAGE_BASE,
	backdropUrl,
	logoUrl,
	posterBlobUrl,
	posterUrl,
	recordPoster,
	stillUrl,
	tmdbImageUrl,
	tmdbProfileUrl,
	type BackdropSize,
	type LogoSize,
	type PosterSize,
	type ProfileSize,
	type StillSize,
	type TmdbImageSize
} from './watch/images.js';
export {
	WATCH_ORIGIN,
	listUri,
	parseReviewLink,
	parseReviewUri,
	parseWatchLink,
	reviewUri,
	watchLinks,
	type ReviewRef,
	type WatchLink,
	type WatchLinks
} from './watch/links.js';
export {
	loadAtmoWatchReview,
	loadWatchReview,
	reviewFromRecord,
	type LoadReviewOptions,
	type ReviewRecordInput
} from './watch/reviews.js';
