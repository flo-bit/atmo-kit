/**
 * Settings from a pasted URL, per legacy card type (Blento's `onUrlHandler`s, the ones that need
 * no network). Each returns the settings it sets, or null when the URL is not its type's. Sizes
 * are the card type's `size`, not set here.
 */
import { detectPlatform, platformHex } from '../platforms.js';

type Data = Record<string, unknown>;

const YOUTUBE =
	/(?=(\s*))\1(?:<a [^>]*?>)??(?=(\s*))\2(?:https?:\/\/)??(?:w{3}\.)??(?:youtube\.com|youtu\.be)\/(?:watch\?v=|embed\/|shorts\/)??([A-Za-z0-9-_]{11})(?:[^\s<>]*)(?=(\s*))\4(?:<\/a>)??(?=(\s*))\5/;
const IMAGE_EXTENSIONS = /\.(jpe?g|png|gif|webp|svg|bmp|ico|avif|tiff?)(\?.*)?$/i;
const BANDCAMP_HOST = /^[a-z\d][a-z\d-]{2,}[a-z\d]\.bandcamp\.com$/i;
const EVENT = 'community.lexicon.calendar.event';

function hostname(url: string): string {
	try {
		return new URL(url).hostname;
	} catch {
		return '';
	}
}

function githubUser(url: string): string | undefined {
	try {
		const parsed = new URL(url);
		if (!/^(www\.)?github\.com$/.test(parsed.hostname)) return undefined;
		const segments = parsed.pathname.split('/').filter(Boolean);
		if (segments.length !== 1) return undefined;
		return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(segments[0])
			? segments[0]
			: undefined;
	} catch {
		return undefined;
	}
}

function plyrTrack(url: string): string | null {
	const match = url.match(/plyr\.fm\/(embed\/)?track\/(\d+)/);
	return match ? `https://plyr.fm/embed/track/${match[2]}` : null;
}

function plyrCollection(url: string): string | null {
	const playlist = url.match(/plyr\.fm\/(embed\/)?playlist\/([a-f0-9-]+)/i);
	if (playlist) return `https://plyr.fm/embed/playlist/${playlist[2]}`;
	const embed = url.match(/plyr\.fm\/embed\/album\/([^/?#]+)\/([^/?#]+)/);
	if (embed) return `https://plyr.fm/embed/album/${embed[1]}/${embed[2]}`;
	const page = url.match(/plyr\.fm\/u\/([^/?#]+)\/album\/([^/?#]+)/);
	return page ? `https://plyr.fm/embed/album/${page[1]}/${page[2]}` : null;
}

/** Per legacy card type: settings from a URL, and the priority among types that accept it. */
export const URL_HANDLERS: Record<
	string,
	{ from: (url: string) => Data | null; priority: number }
> = {
	link: {
		priority: 0,
		from: (url) => ({ href: url, domain: hostname(url), hasFetched: false })
	},
	image: {
		priority: 3,
		from: (url) => (IMAGE_EXTENSIONS.test(url) ? { image: url, alt: '', href: '' } : null)
	},
	bigsocial: {
		priority: 1,
		from: (url) => {
			const platform = detectPlatform(url);
			return platform ? { platform, color: platformHex(platform), href: url } : null;
		}
	},
	youtubeVideo: {
		priority: 2,
		from: (url) => {
			const id = url.match(YOUTUBE)?.[3];
			return id
				? {
						poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
						youtubeId: id,
						href: url,
						showInline: true
					}
				: null;
		}
	},
	'spotify-list-embed': {
		priority: 2,
		from: (url) => {
			const match = url.match(/open\.spotify\.com\/(album|playlist)\/([a-zA-Z0-9]+)/);
			return match ? { spotifyType: match[1], spotifyId: match[2], href: url } : null;
		}
	},
	'apple-music-embed': {
		priority: 2,
		from: (url) => {
			const match = url.match(
				/music\.apple\.com\/([a-z]{2})\/(album|playlist)\/[^/]+\/([a-zA-Z0-9._-]+)/
			);
			return match
				? {
						appleMusicType: match[2],
						appleMusicId: match[3],
						appleMusicStorefront: match[1],
						href: url
					}
				: null;
		}
	},
	'soundcloud-embed': {
		priority: 2,
		from: (url) =>
			/^https?:\/\/(www\.)?soundcloud\.com\/[\w-]+(\/[\w-]+)*\/?(\?.*)?$/.test(url)
				? { href: url }
				: null
	},
	'bandcamp-embed': {
		priority: 2,
		from: (url) => {
			try {
				const parsed = new URL(url);
				const kind = parsed.pathname.split('/')[1];
				return BANDCAMP_HOST.test(parsed.hostname) && (kind === 'album' || kind === 'track')
					? { href: url }
					: null;
			} catch {
				return null;
			}
		}
	},
	'plyr-fm': {
		priority: 2,
		from: (url) => {
			const href = plyrTrack(url);
			return href ? { href } : null;
		}
	},
	'plyr-fm-collection': {
		priority: 3,
		from: (url) => {
			const href = plyrCollection(url);
			return href ? { href } : null;
		}
	},
	gif: {
		priority: 5,
		from: (url) => {
			const id =
				url.match(/giphy\.com\/gifs\/(?:.*-)?([a-zA-Z0-9]+)(?:\?|$)/)?.[1] ??
				url.match(/media\.giphy\.com\/media\/([a-zA-Z0-9]+)\//)?.[1];
			return id ? { url: `https://media.giphy.com/media/${id}/giphy.mp4` } : null;
		}
	},
	blueskyPost: {
		priority: 2,
		from: (url) => {
			const match = url.match(
				/^https?:\/\/(?:www\.)?bsky\.app\/profile\/([^/]+)\/post\/([A-Za-z0-9]+)\/?$/
			);
			return match ? { uri: `at://${match[1]}/app.bsky.feed.post/${match[2]}`, href: url } : null;
		}
	},
	blueskyFeed: {
		priority: 1,
		from: (url) => {
			const actor = url.match(/bsky\.app\/profile\/([^/]+)\/?$/)?.[1];
			if (!actor) return null;
			return actor.startsWith('did:') ? { did: actor } : { handle: actor };
		}
	},
	githubProfile: {
		priority: 5,
		from: (url) => {
			const user = githubUser(url);
			return user ? { href: url, user } : null;
		}
	},
	githubContributors: {
		priority: 1,
		from: (url) => {
			const match = url.match(/github\.com\/([^/]+)\/([^/]+)/);
			return match ? { owner: match[1], repo: match[2] } : null;
		}
	},
	rssFeed: {
		priority: 1,
		from: (url) => {
			let parsed: URL;
			try {
				parsed = new URL(url.trim());
			} catch {
				return null;
			}
			if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
			const feed = /(?:^|\/)(?:feed|feeds|rss|atom)(?:[/?#]|$)|\.(?:rss|xml|atom)(?:[?#]|$)/i.test(
				`${parsed.pathname}${parsed.search}${parsed.hash}`
			);
			return feed ? { href: parsed.toString() } : null;
		}
	},
	event: {
		priority: 5,
		from: (url) => {
			const atmo = url.match(/^https?:\/\/atmo\.rsvp\/p\/([^/]+)\/e\/([^/?#]+)/);
			if (atmo) return { uri: `at://${atmo[1]}/${EVENT}/${atmo[2]}` };
			const smoke = url.match(/^https?:\/\/smokesignal\.events\/(did:[^/]+)\/([^/?#]+)/);
			if (smoke) return { uri: `at://${smoke[1]}/${EVENT}/${smoke[2]}` };
			const at = url.match(/^at:\/\/([^/]+)\/([^/]+)\/([^/?#]+)/);
			return at && at[2] === EVENT ? { uri: `at://${at[1]}/${at[2]}/${at[3]}` } : null;
		}
	},
	'grain-gallery': {
		priority: 2,
		from: (url) => {
			const match = url.match(/grain\.social\/profile\/([^/]+)\/gallery\/([A-Za-z0-9]+)/);
			return match ? { galleryUri: `at://${match[1]}/social.grain.gallery/${match[2]}` } : null;
		}
	},
	sembleCollection: {
		priority: 5,
		from: (url) => {
			const match = url.match(
				/^https?:\/\/semble\.so\/profile\/([^/]+)\/collections\/([a-z0-9]+)$/
			);
			return match ? { handle: match[1], collectionRkey: match[2], href: url } : null;
		}
	}
};
