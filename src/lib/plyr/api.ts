import { parsePlyrLink, type PlyrLink } from './links.js';

export type PlyrTrack = {
	title: string;
	artist: string;
	duration?: number;
	artwork?: string;
	href?: string;
	cid?: string;
};
export type PlyrItem = {
	kind: PlyrLink['kind'];
	title: string;
	href?: string;
	tracks: readonly PlyrTrack[];
};

type Query = 'getTrack' | 'getAlbum' | 'getPlaylist' | 'getArtist' | 'listTracks' | 'getPlayback';
async function query(
	method: Query,
	params: Record<string, string>,
	signal?: AbortSignal
): Promise<unknown> {
	const url = `https://api.plyr.fm/xrpc/fm.plyr.unspecced.${method}?${new URLSearchParams(params)}`;
	const response = await fetch(url, {
		signal,
		credentials: 'omit',
		redirect: 'error',
		referrerPolicy: 'no-referrer',
		cache: 'no-store'
	});
	if (!response.ok) throw new Error(`plyr.fm: ${response.status}`);
	return response.json();
}
function object(value: unknown): Record<string, unknown> {
	return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
function text(value: unknown) {
	return typeof value === 'string' ? value.trim() : '';
}
export function safeArtwork(value: unknown) {
	const src = text(value);
	if (/^https:\/\/images\.plyr\.fm\/images\/[\w-]+\.(?:png|jpe?g|webp|avif)$/i.test(src))
		return src;
	if (/^https:\/\/media\.plyr\.fm\/images\/b[a-z2-7]+(?:\?did=did:plc:[a-z2-7]{24})?$/.test(src))
		return src;
	return undefined;
}
function track(value: unknown): PlyrTrack | null {
	const raw = object(value),
		access = object(raw.access),
		labels = object(raw.moderation),
		meta = object(raw.metadata),
		profile = object(object(raw.artist).profile),
		record = object(raw.record);
	const link = parsePlyrLink(`https://plyr.fm/track/${text(raw.id)}`);
	if (
		raw.object !== 'track' ||
		!link?.uri ||
		link.uri !== record.uri ||
		!text(record.cid) ||
		!text(meta.title) ||
		access.visibility !== 'public' ||
		access.gate !== null ||
		access.space_uri !== null ||
		access.in_discovery !== true ||
		![labels.self_labels, labels.operator_labels, labels.account_labels].every(
			(v) => Array.isArray(v) && v.length === 0
		)
	)
		return null;
	const seconds = meta.duration_seconds;
	return {
		title: text(meta.title),
		artist: text(meta.artist_name) || text(profile.display_name) || text(profile.handle),
		href: link.href,
		cid: text(record.cid),
		duration:
			typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
		artwork: safeArtwork(object(object(raw.media).artwork).url)
	};
}

/** Explicit metadata read only. No media, play receipts or account access. */
export async function readPlyr(input: string, signal?: AbortSignal): Promise<PlyrItem> {
	const link = parsePlyrLink(input);
	if (!link) throw new Error('Invalid plyr.fm link');
	const { kind, href, actor, legacyId, uri } = link;
	if (actor) {
		const artist = object(await query('getArtist', { actor }, signal));
		if (artist.object !== 'artist' || !text(artist.did)) throw new Error('Artist unavailable');
		const page = object(
			await query('listTracks', { artistDid: text(artist.did), limit: '20' }, signal)
		);
		if (!Array.isArray(page.data)) throw new Error('Tracks unavailable');
		const tracks = page.data
			.filter((v) => object(object(v).artist).did === artist.did)
			.map(track)
			.filter((t) => t !== null);
		return { kind, href, title: text(artist.display_name) || text(artist.handle) || actor, tracks };
	}
	if (kind === 'track' && (uri || legacyId)) {
		const raw = object(await query('getTrack', uri ? { uri } : { legacyId: legacyId! }, signal));
		const song = track(raw);
		if (!song || (uri ? object(raw.record).uri !== uri : String(raw.legacy_id) !== legacyId))
			throw new Error('Track unavailable');
		// The provider's public track page prefers its numeric alias. Keep the
		// resolved record link on the song for playback and the embed loader.
		const page =
			Number.isSafeInteger(raw.legacy_id) && Number(raw.legacy_id) > 0
				? `https://plyr.fm/track/${raw.legacy_id}`
				: href;
		return { kind, href: page, title: song.title, tracks: [song] };
	}
	if (uri && (kind === 'album' || kind === 'playlist')) {
		const list = object(
			await query(kind === 'album' ? 'getAlbum' : 'getPlaylist', { uri }, signal)
		);
		if (list.object !== kind || object(list.record).uri !== uri || !Array.isArray(list.members))
			throw new Error('Collection unavailable');
		const cover = safeArtwork(object(object(list.media).artwork).url);
		const tracks = list.members.flatMap((member) => {
			const row = object(member),
				song = row.availability === 'available' ? track(row.track) : null;
			return song ? [{ ...song, artwork: song.artwork ?? cover }] : [];
		});
		return { kind, href, title: text(object(list.metadata).name), tracks };
	}
	throw new Error('Use the plyr.fm embed for this link');
}

/** null means provider-only playback, not a media failure. Never return a record origin. */
export async function delivery(song: PlyrTrack, signal: AbortSignal) {
	const link = song.href && parsePlyrLink(song.href);
	if (link && link.kind === 'track' && link.uri && song.cid) {
		const data = object(await query('getPlayback', { uri: link.uri }, signal));
		const record = object(data.record),
			availability = object(data.availability),
			media = object(availability.delivery);
		if (
			data.object === 'playback' &&
			record.uri === link.uri &&
			record.cid === song.cid &&
			availability.status === 'available' &&
			!availability.space &&
			(data.authorization === undefined || object(data.authorization).status === 'granted')
		) {
			// Some public catalog items only have an artist-authored source. Let
			// plyr.fm handle these without handing the unverified URL to Audio.
			if (media.source === 'authored_record' && media.integrity === 'unverified') return null;
			if (
				media.source === 'verified_delivery' &&
				media.integrity === 'verified_blob_cid' &&
				text(media.media_type).startsWith('audio/') &&
				typeof media.url === 'string' &&
				/^https:\/\/media\.plyr\.fm\/audio\/[\w-]+$/.test(media.url)
			)
				return media.url;
		}
	}
	throw new Error('Audio unavailable');
}
