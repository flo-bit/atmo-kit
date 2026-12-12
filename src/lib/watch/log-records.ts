import { backdropUrl } from './images.js';
import {
	LIST_ITEM_COLLECTION,
	REVIEW_COLLECTION,
	type PopfeedBlob,
	type PopfeedListItem,
	type PopfeedReview
} from './records.js';
import type { MediaIdentity, MediaImage } from './types.js';

export type LogMedia = MediaIdentity & { posterUrl?: string };
export type LogMetadata = Pick<PopfeedReview, 'mainCredit' | 'mainCreditRole'> & {
	/** Popfeed datetime, e.g. 1999-03-31T00:00:00.000Z, not a TMDB calendar date. */
	releaseDate?: string;
	title: string;
	backdrop: MediaImage | null;
	genres: string[];
	imdbId?: string;
};
export type LogInput = Required<
	Pick<PopfeedReview, 'createdAt' | 'rating' | 'text' | 'containsSpoilers' | 'isRevisit'>
>;

type PreparedMedia = {
	media: LogMedia;
	metadata: LogMetadata;
	poster?: PopfeedBlob;
	/** Full rating target, including when converting between collections. */
	existing?: PopfeedReview | PopfeedListItem;
};

// Only shared media fields cross collections. Never spread a list item into a review or vice versa.
function mediaFields(
	{ media, metadata, poster, existing }: PreparedMedia,
	destination: typeof REVIEW_COLLECTION | typeof LIST_ITEM_COLLECTION
) {
	// The optional nested type names its parent collection, unlike the IDs themselves.
	const identifiers: PopfeedReview['identifiers'] & { $type?: string } = {
		...existing?.identifiers,
		tmdbId: String(media.tmdbId),
		...(metadata.imdbId ? { imdbId: metadata.imdbId } : {})
	};
	if (existing && existing.$type !== destination && identifiers.$type) {
		identifiers.$type = `${destination}#identifiers`;
	}
	const backdrop = backdropUrl(metadata.backdrop, 'original') ?? existing?.backdropUrl;
	const posterUrl = media.posterUrl ?? existing?.posterUrl;
	const releaseDate = metadata.releaseDate ?? existing?.releaseDate;
	const mainCredit = metadata.mainCredit ?? existing?.mainCredit;
	const mainCreditRole = metadata.mainCreditRole ?? existing?.mainCreditRole;
	poster ??= existing?.poster;
	return {
		identifiers,
		creativeWorkType: media.creativeWorkType,
		title: metadata.title,
		genres: metadata.genres,
		...(poster ? { poster } : {}),
		...(posterUrl ? { posterUrl } : {}),
		...(existing?.backdrop ? { backdrop: existing.backdrop } : {}),
		...(backdrop ? { backdropUrl: backdrop } : {}),
		...(releaseDate ? { releaseDate } : {}),
		...(mainCredit ? { mainCredit } : {}),
		...(mainCreditRole ? { mainCreditRole } : {})
	};
}

/** Merge into the full PDS value, not a card or projection: other clients' fields survive. */
export function buildReviewRecord(
	input: PreparedMedia & {
		log: LogInput;
		tags?: string[];
	}
): PopfeedReview {
	const { log, tags } = input;
	const existing = input.existing?.$type === REVIEW_COLLECTION ? input.existing : undefined;
	return {
		...existing,
		...mediaFields(input, REVIEW_COLLECTION),
		$type: REVIEW_COLLECTION,
		rating: log.rating,
		createdAt: log.createdAt,
		text: log.text,
		containsSpoilers: log.containsSpoilers,
		isRevisit: log.isRevisit,
		facets: Array.isArray(existing?.facets) ? existing.facets : [],
		tags: tags ?? (Array.isArray(existing?.tags) ? existing.tags : [])
	};
}

/** Without completedAt this is a plain list item, not a watched entry. */
export function buildListItemRecord(
	input: PreparedMedia & Pick<PopfeedListItem, 'listUri' | 'listType' | 'addedAt' | 'completedAt'>
): PopfeedListItem {
	const { listUri, listType, addedAt, completedAt } = input;
	return {
		$type: LIST_ITEM_COLLECTION,
		listUri,
		...(listType ? { listType } : {}),
		...mediaFields(input, LIST_ITEM_COLLECTION),
		addedAt,
		...(completedAt ? { completedAt, status: '#finished' } : {})
	};
}

/** Equal dates mark a title as watched without adding a second diary entry. */
export function watchedItemDates(watchedAt: string, kind: 'log' | 'marker', now: number) {
	if (kind === 'marker') return { addedAt: watchedAt, completedAt: watchedAt };
	const addedAt = new Date(Date.parse(watchedAt) === now ? now + 1 : now).toISOString();
	return { addedAt, completedAt: watchedAt };
}

/** Diary classification only. Even a marker may hold notes, progress or other client data. */
export function isWatchedMarker(value: { addedAt?: unknown; completedAt?: unknown }) {
	return (
		typeof value.completedAt !== 'string' ||
		Date.parse(value.completedAt) === Date.parse(String(value.addedAt))
	);
}
