import type {
	MediaListModel,
	MediaSummary,
	ReviewCardModel,
	WatchActor,
	WatchLinks
} from '#lib/watch-data.js';
import coastPoster from '../assets/poster-coast.webp';
import duskPoster from '../assets/poster-dusk.webp';
import forestPoster from '../assets/poster-forest.webp';
import greyPoster from '../assets/poster-grey.webp';
import { mika } from './fixtures.js';

// Made-up titles with local pictures: the examples never contact TMDB, a PDS or atmo.watch.
const poster = (url: string) => ({ source: 'remote', url }) as const;

export const titles: MediaSummary[] = [
	{
		creativeWorkType: 'movie',
		tmdbId: 9001,
		title: 'The Long Shore',
		poster: poster(coastPoster),
		year: '2019'
	},
	{
		creativeWorkType: 'movie',
		tmdbId: 9002,
		title: 'High Country',
		poster: poster(forestPoster),
		year: '2021'
	},
	{
		creativeWorkType: 'tv_show',
		tmdbId: 9003,
		title: 'Ember Peak',
		poster: poster(duskPoster),
		year: '2024'
	},
	{
		creativeWorkType: 'movie',
		tmdbId: 9004,
		title: 'Salt and Chalk',
		poster: poster(greyPoster),
		year: '1962'
	},
	{ creativeWorkType: 'movie', tmdbId: 9005, title: 'Night Ferry', poster: null, year: '2008' }
];

export const people: WatchActor[] = [
	{
		did: 'did:plc:abcdefghijklmnopqrstuvwx',
		handle: 'mika.example.com',
		displayName: 'Mika Chen',
		avatarUrl: mika
	},
	{ did: 'did:plc:zyxwvutsrqponmlkjihgfedcb', handle: 'noor.example.com' }
];

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

export const reviews: ReviewCardModel[] = [
	{
		uri: `at://${people[0].did}/social.popfeed.feed.review/3lwatchdemo1`,
		createdAt: daysAgo(2),
		author: people[0],
		media: titles[0],
		rating: 9,
		isRevisit: true,
		text: 'Better the second time. The long takes on the beach let the quiet do the work, and the last ten minutes still got me.',
		containsSpoilers: false,
		likeCount: 4,
		commentCount: 2
	},
	{
		uri: `at://${people[1].did}/social.popfeed.feed.review/3lwatchdemo2`,
		createdAt: daysAgo(9),
		author: people[1],
		media: titles[2],
		rating: 7,
		isRevisit: false,
		text: 'The sister was the one who lit the fire all along, which makes the first episode play completely differently on a rewatch.',
		containsSpoilers: true,
		likeCount: 1,
		commentCount: 0
	},
	{
		uri: `at://${people[1].did}/social.popfeed.feed.review/3lwatchdemo3`,
		createdAt: daysAgo(40),
		author: people[1],
		media: titles[3],
		rating: 0,
		isRevisit: false,
		text: 'Not sure how to rate this one. Gorgeous to look at, slow to the point of stillness.',
		containsSpoilers: false,
		likeCount: 0,
		commentCount: 0
	},
	{
		uri: `at://${people[0].did}/social.popfeed.feed.review/3lwatchdemo4`,
		createdAt: daysAgo(400),
		author: people[0],
		media: titles[4],
		rating: 6,
		isRevisit: false,
		text: '',
		containsSpoilers: false,
		likeCount: 0,
		commentCount: 0
	}
];

export const lists: MediaListModel[] = [
	{
		uri: `at://${people[0].did}/social.popfeed.feed.list/3lwatchlist1`,
		rkey: '3lwatchlist1',
		author: people[0],
		name: 'Coastlines',
		description: '',
		ordered: false,
		createdAt: daysAgo(30),
		itemCount: 12,
		previewItems: [titles[0], titles[3], titles[4]]
	},
	{
		uri: `at://${people[0].did}/social.popfeed.feed.list/3lwatchlist2`,
		rkey: '3lwatchlist2',
		author: people[0],
		name: 'Watchlist',
		description: '',
		listType: 'watchlist',
		ordered: false,
		createdAt: daysAgo(90),
		itemCount: 1,
		previewItems: [titles[1]]
	}
];

/** The examples' links stay in the playground. */
export const playgroundLinks: WatchLinks = {
	media: () => '/components/PosterCard',
	profile: () => '/components/ReviewCard',
	review: () => '/components/ReviewCard',
	list: () => '/components/ListCard'
};
