import type { MediaIdentity, MediaSummary, SupportedCreativeWorkType } from './types.js';

/** `movie` and `tv_show`; undefined for Popfeed's other kinds of work (music, books, games…). */
export function supportedCreativeWorkType(value: unknown): SupportedCreativeWorkType | undefined {
	return value === 'movie' || value === 'tv_show' ? value : undefined;
}

export function isSupportedCreativeWorkType(value: unknown): value is SupportedCreativeWorkType {
	return supportedCreativeWorkType(value) !== undefined;
}

/**
 * The film or show a Popfeed record is about: its kind and TMDB id. Undefined for other kinds of
 * work and for records without a usable TMDB id.
 */
export function mediaIdentityOf(record: {
	creativeWorkType?: unknown;
	identifiers?: { tmdbId?: unknown } | null;
}): MediaIdentity | undefined {
	const creativeWorkType = supportedCreativeWorkType(record.creativeWorkType);
	const raw = record.identifiers?.tmdbId;
	// Digits only, as in `parseTmdbId`: no `0x1F`, `1e3` or spaces.
	const digits = typeof raw === 'number' ? String(raw) : raw;
	if (!creativeWorkType || typeof digits !== 'string' || !/^\d+$/.test(digits)) return undefined;
	const tmdbId = Number(digits);
	return Number.isSafeInteger(tmdbId) && tmdbId > 0 ? { creativeWorkType, tmdbId } : undefined;
}

/** `movie` → `movie`, `tv` → `tv_show`: the first segment of a title's path. */
export function parseMediaRouteKind(value: unknown): SupportedCreativeWorkType | undefined {
	if (value === 'movie') return 'movie';
	if (value === 'tv') return 'tv_show';
	return undefined;
}

export function toMediaRouteKind(creativeWorkType: SupportedCreativeWorkType): 'movie' | 'tv' {
	return creativeWorkType === 'tv_show' ? 'tv' : 'movie';
}

/** A stable title URL independent of incoming slugs, query strings and leading zeros. */
export function mediaCanonicalPath(
	media: Pick<MediaSummary, 'creativeWorkType' | 'tmdbId' | 'title'>
) {
	return `/${toMediaRouteKind(media.creativeWorkType)}/${media.tmdbId}-${slugify(media.title)}`;
}

/** One key per film or show, e.g. for `{#each}`: `movie:603`. */
export function mediaKey(media: MediaIdentity) {
	return `${media.creativeWorkType}:${media.tmdbId}`;
}

/** The TMDB id at the start of a path segment (`603-the-matrix`), or null. */
export function parseTmdbId(value: string): number | null {
	const rawId = value.split('-', 1)[0];

	if (!/^\d+$/.test(rawId)) return null;

	const id = Number(rawId);
	return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function slugify(value: string) {
	return (
		value
			.toLowerCase()
			.trim()
			.replace(/\s+/g, '-')
			.replace(/[^a-z0-9-]/g, '')
			.replace(/-+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 100) || 'item'
	);
}

/** The year of an ISO-ish date (`2024-05-01`, `2024`), or null. */
export function yearOf(date: string | null | undefined) {
	return date && /^\d{4}/.test(date) ? date.slice(0, 4) : null;
}

const INVALID_HANDLE = 'handle.invalid';

/**
 * The handle to use for an account, or its DID when the handle is missing or does
 * not verify (`handle.invalid`). The result always works as a profile route param.
 */
export function accountHandle(handle: string | null | undefined, did: string): string {
	const clean = handle?.replace(/^@/, '').trim();
	return clean && clean.toLowerCase() !== INVALID_HANDLE ? clean : did;
}

/** `@alice.test`, or a shortened DID for an account without a working handle. */
export function handleLabel(handle: string): string {
	const clean = handle.replace(/^@/, '');
	if (!clean.startsWith('did:')) return `@${clean}`;
	// did:plc identifiers are random; a did:web is a readable domain.
	if (!clean.startsWith('did:plc:')) return clean;
	return clean.length > 18 ? `${clean.slice(0, 16)}…` : clean;
}
