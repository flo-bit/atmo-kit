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
export type LogMetadata = Pick<PopfeedReview, 'releaseDate' | 'mainCredit' | 'mainCreditRole'> & {
	title: string;
	backdrop: MediaImage | null;
	genres: string[];
	imdbId?: string;
};
export type LogInput = Required<
	Pick<PopfeedReview, 'createdAt' | 'rating' | 'text' | 'containsSpoilers' | 'isRevisit'>
>;

type PreparedMedia = { media: LogMedia; metadata: LogMetadata; poster?: PopfeedBlob };

function mediaFields({ media, metadata, poster }: PreparedMedia) {
	const backdrop = backdropUrl(metadata.backdrop, 'original');
	return {
		identifiers: {
			tmdbId: String(media.tmdbId),
			...(metadata.imdbId ? { imdbId: metadata.imdbId } : {})
		},
		creativeWorkType: media.creativeWorkType,
		title: metadata.title,
		genres: metadata.genres,
		...(poster ? { poster } : {}),
		...(media.posterUrl ? { posterUrl: media.posterUrl } : {}),
		...(backdrop ? { backdropUrl: backdrop } : {}),
		...(metadata.releaseDate ? { releaseDate: metadata.releaseDate } : {}),
		...(metadata.mainCredit ? { mainCredit: metadata.mainCredit } : {}),
		...(metadata.mainCreditRole ? { mainCreditRole: metadata.mainCreditRole } : {})
	};
}

/** Merge into the full PDS value, not a card or projection: other clients' fields survive. */
export function buildReviewRecord(
	input: PreparedMedia & {
		existing?: PopfeedReview;
		log: LogInput;
		tags?: string[];
	}
): PopfeedReview {
	const { existing, log, tags } = input;
	const fields = mediaFields(input);
	return {
		...existing,
		...fields,
		$type: REVIEW_COLLECTION,
		identifiers: { ...existing?.identifiers, ...fields.identifiers },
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
		...mediaFields(input),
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

export function isWatchedMarker(value: { addedAt?: unknown; completedAt?: unknown }) {
	return (
		typeof value.completedAt !== 'string' ||
		Date.parse(value.completedAt) === Date.parse(String(value.addedAt))
	);
}
