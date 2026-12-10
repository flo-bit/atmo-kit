/**
 * How far each card kind is editable, and the legacy card type its settings belong to: the part of
 * the card kinds a renderer needs, without their writes (and so without the drawing renderer and
 * hashing a drawing's write pulls in). `match.spec.ts` checks it against `CARD_KINDS`.
 */
import { readCard, type CardReading, type ReadContext } from './read.js';

export type EditLevel = 'content' | 'look' | 'cell';

export const KIND_LEVELS: Readonly<Record<string, readonly [cardType: string, level: EditLevel]>> =
	{
		text: ['text', 'content'],
		section: ['section', 'content'],
		'fluid-text': ['fluid-text', 'content'],
		link: ['link', 'content'],
		image: ['image', 'content'],
		bigsocial: ['bigsocial', 'content'],
		germ: ['bigsocial', 'content'],
		button: ['button', 'content'],
		mapLocation: ['mapLocation', 'content'],
		youtubeVideo: ['youtubeVideo', 'content'],
		'spotify-list-embed': ['spotify-list-embed', 'content'],
		'apple-music-embed': ['apple-music-embed', 'content'],
		'bandcamp-embed': ['bandcamp-embed', 'content'],
		'soundcloud-embed': ['soundcloud-embed', 'content'],
		'plyr-fm': ['plyr-fm', 'content'],
		'plyr-fm-collection': ['plyr-fm-collection', 'content'],
		livestreamEmbed: ['livestreamEmbed', 'content'],
		gif: ['gif', 'content'],
		embed: ['embed', 'content'],
		embedLink: ['link', 'content'],
		blueskyPost: ['blueskyPost', 'content'],
		event: ['event', 'content'],
		'grain-gallery': ['grain-gallery', 'content'],
		sembleCollection: ['sembleCollection', 'content'],
		recordLink: ['atmo', 'look'],
		rpgActor: ['rpgActor', 'content'],
		statusphere: ['statusphere', 'content'],
		bufoStatus: ['bufoStatus', 'content'],
		latestLivestream: ['latestLivestream', 'content'],
		publicationList: ['publicationList', 'content'],
		latestPost: ['latestPost', 'content'],
		blueskyFeed: ['blueskyFeed', 'content'],
		friends: ['friends', 'content'],
		guestbook: ['guestbook', 'content'],
		recentPopfeedReviews: ['recentPopfeedReviews', 'content'],
		recentTealFMPlays: ['recentTealFMPlays', 'content'],
		recentRockskyPlays: ['recentRockskyPlays', 'content'],
		upcomingEvents: ['upcomingEvents', 'content'],
		upcomingRsvps: ['upcomingRsvps', 'content'],
		npmxLikes: ['npmxLikes', 'content'],
		atprotocollections: ['atprotocollections', 'content'],
		margin: ['margin', 'content'],
		githubProfile: ['githubProfile', 'content'],
		githubContributors: ['githubContributors', 'content'],
		listenbrainzNowPlaying: ['listenbrainzNowPlaying', 'content'],
		listenbrainzRecentListens: ['listenbrainzRecentListens', 'content'],
		rssFeed: ['rssFeed', 'content'],
		clock: ['clock', 'content'],
		countdown: ['countdown', 'content'],
		draw: ['draw', 'content'],
		vcard: ['vcard', 'content'],
		video: ['video', 'content'],
		blueskyMedia: ['blueskyMedia', 'content'],
		'dino-game': ['dino-game', 'look'],
		tetris: ['tetris', 'look'],
		list: ['atmo', 'look'],
		group: ['atmo', 'look'],
		document: ['atmo', 'look'],
		fallback: ['link', 'cell']
	};

/**
 * Render-only matching: what a node reads as (`readCard`) and how far it is editable, without the
 * card types' writes. For renderers and registries; the editor uses `matchCoreCard`.
 */

export interface CardMatchInfo extends CardReading {
	level: EditLevel;
}

export function matchCard(
	node: Record<string, unknown> & { id: string },
	ctx?: ReadContext
): CardMatchInfo | null {
	const reading = readCard(node as never, ctx ?? { did: '' });
	if (!reading) return null;
	const known = KIND_LEVELS[reading.kind];
	return { ...reading, level: known ? known[1] : 'cell' };
}

export { readCard, TILES, type CardReading, type ReadContext } from './read.js';
export { detectPlatform, platformHex, PLATFORM_HEX } from '../platforms.js';
