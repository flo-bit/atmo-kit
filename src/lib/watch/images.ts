import { isDid } from '@atcute/lexicons/syntax';
import { cdnUrl } from '../events/atproto-helpers.js';
import { safeHttpUrl } from '../urls.js';
import type { MediaImage } from './types.js';

/** TMDB's image server; a picture's URL is this, a size and its path. */
export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/';

export type PosterSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'original';
export type BackdropSize = 'w300' | 'w780' | 'w1280' | 'original';
export type StillSize = 'w92' | 'w185' | 'w300' | 'original';
export type ProfileSize = 'w45' | 'w185' | 'h632' | 'original';
export type LogoSize = 'w45' | 'w92' | 'w154' | 'w185' | 'w300' | 'w500' | 'original';
export type TmdbImageSize = PosterSize | BackdropSize | StillSize | ProfileSize | LogoSize;

/** `/abc.jpg` at `w342` → `https://image.tmdb.org/t/p/w342/abc.jpg`. */
export function tmdbImageUrl(path: string, size: TmdbImageSize): string {
	return `${TMDB_IMAGE_BASE}${size}${path}`;
}

function imageUrl(image: MediaImage | null | undefined, size: TmdbImageSize) {
	if (!image) return undefined;
	return image.source === 'tmdb' ? tmdbImageUrl(image.path, size) : image.url;
}

export function posterUrl(image: MediaImage | null | undefined, size: PosterSize = 'w500') {
	return imageUrl(image, size);
}

export function backdropUrl(image: MediaImage | null | undefined, size: BackdropSize = 'w1280') {
	return imageUrl(image, size);
}

export function stillUrl(image: MediaImage | null | undefined, size: StillSize = 'w300') {
	return imageUrl(image, size);
}

/** A person's picture on TMDB, from its path. */
export function tmdbProfileUrl(path: string | null | undefined, size: ProfileSize = 'h632') {
	return path ? tmdbImageUrl(path, size) : undefined;
}

export function logoUrl(path: string | null | undefined, size: LogoSize = 'w92') {
	return path ? tmdbImageUrl(path, size) : undefined;
}

/**
 * The CID of a blob as records and indexes give it: `ref.$link`, a legacy `cid`, or JSON, at
 * most two `original`s deep (as deep as indexes nest them).
 */
function blobCid(value: unknown, depth = 0): string | undefined {
	if (typeof value === 'string') {
		try {
			value = JSON.parse(value);
		} catch {
			return undefined;
		}
	}
	if (!value || typeof value !== 'object') return undefined;
	const blob = value as { ref?: { $link?: unknown }; cid?: unknown; original?: unknown };
	if (typeof blob.ref?.$link === 'string') return blob.ref.$link;
	if (typeof blob.cid === 'string') return blob.cid;
	return depth < 2 ? blobCid(blob.original, depth + 1) : undefined;
}

/**
 * A poster blob of `did`'s record on Bluesky's image CDN (see `configureAtproto({ cdn })`), as
 * WebP. Undefined when `did` is not a DID or the blob has no CID.
 */
export function posterBlobUrl(
	did: string,
	blob: unknown,
	preset: 'feed_thumbnail' | 'feed_fullsize' | 'avatar' | 'banner' = 'feed_thumbnail'
): string | undefined {
	const cid = blobCid(blob);
	if (!isDid(did) || !cid || !/^[a-z0-9]+$/i.test(cid)) return undefined;
	return `${cdnUrl()}/img/${preset}/plain/${did}/${cid}@webp`;
}

/** A URL on TMDB's image server, which is where Popfeed's and atmo.watch's `posterUrl`s lead. */
function tmdbImage(value: unknown): string | undefined {
	const url = safeHttpUrl(value);
	return url?.startsWith('https://image.tmdb.org/') ? url : undefined;
}

/**
 * A record's poster: its `poster` blob from the CDN, else its `posterUrl` when that is on TMDB's
 * image server, else null. Any other `posterUrl` is left out: viewers' browsers would load it
 * from a server the author picked. `did` is the record's author.
 */
export function recordPoster(
	did: string,
	value: { poster?: unknown; posterUrl?: unknown }
): MediaImage | null {
	const url =
		(value.poster ? posterBlobUrl(did, value.poster) : undefined) ?? tmdbImage(value.posterUrl);
	return url ? { source: 'remote', url } : null;
}
