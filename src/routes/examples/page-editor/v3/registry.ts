// What can be put on a page. The editor is driven by this list: a host passes the element types
// it allows (the spec's `CardType` registry) and the chooser, paste detection and settings follow.
// Names and groups are Blento's card types. Most views are stand-ins; the node shapes of the
// types the format has no content for yet are placeholders (`page.atmo.card#<type>`).
import {
	AudioLines,
	BookOpen,
	Bookmark,
	CalendarDays,
	ChefHat,
	Clock,
	Code,
	Contact,
	Database,
	Disc3,
	FormInput,
	Gamepad2,
	GitBranch,
	Heading,
	Heart,
	Highlighter,
	Hourglass,
	Image,
	ImagePlay,
	Images,
	Kanban,
	LayoutGrid,
	Link,
	List,
	Lock,
	Mail,
	MapPin,
	MessageCircle,
	MessagesSquare,
	MousePointerClick,
	Music,
	Newspaper,
	Package,
	Pencil,
	Play,
	Podcast,
	Radio,
	Rocket,
	Rss,
	Share2,
	Smile,
	Star,
	StickyNote,
	Swords,
	Timer,
	Trophy,
	Tv,
	Type,
	UserRound,
	Users,
	Video,
	Waves,
	type IconNode
} from '@sketchyicons/svelte';

export type Field = {
	key: string;
	label: string;
	kind: 'text' | 'url' | 'handle' | 'number' | 'date' | 'toggle' | 'select' | 'choice';
	options?: [value: string, label: string][];
	placeholder?: string;
	/** Shown behind "More", so a long list still opens short. */
	more?: boolean;
	/** The element is not useful until this is filled in: its settings open when it is added. */
	required?: boolean;
};
export type View =
	| 'link'
	| 'button'
	| 'text'
	| 'heading'
	| 'image'
	| 'map'
	| 'embed'
	| 'clock'
	| 'countdown'
	| 'stub';
export type ElementType = {
	type: string;
	meta: { name: string; icon: IconNode; group: string; keywords?: string };
	view: View;
	/** Only fits a grid: not offered in a list layout. Others adapt (a card in a grid, a row in a list). */
	fits?: 'grid';
	/** Columns and rows in an eight-column grid. */
	size: [number, number];
	/** The settings that are not text on the page. */
	fields: Field[];
	/** A stand-in card has a title that is edited on the page. */
	title?: string;
	/** What the stand-in shows under its name: the value of this setting. */
	summary?: string;
	/** The stand-in lists things. */
	rows?: boolean;
	create: {
		blank?: Record<string, unknown>;
		/** A pasted address that is this element. The first group, if any, is the `into` setting. */
		fromUrl?: RegExp;
		into?: string;
	};
};

const count: Field = {
	key: 'count',
	label: 'How many',
	kind: 'select',
	options: [
		['3', '3'],
		['5', '5'],
		['10', '10']
	]
};
const account = (label = 'Account', required = true): Field => ({
	key: 'handle',
	label,
	kind: 'handle',
	placeholder: 'you.example.com',
	required
});
const address = (placeholder = 'example.com'): Field => ({
	key: 'uri',
	label: 'Address',
	kind: 'url',
	placeholder,
	required: true
});
const user = (label: string): Field => ({ key: 'user', label, kind: 'text', required: true });
const zones = [
	'Europe/Berlin',
	'Europe/London',
	'America/New_York',
	'America/Chicago',
	'Asia/Tokyo'
];

type Options = Partial<Omit<ElementType, 'type' | 'meta' | 'view' | 'create'>> & {
	keywords?: string;
	blank?: Record<string, unknown>;
	fromUrl?: RegExp;
	into?: string;
};
let group = '';
const el = (
	type: string,
	name: string,
	icon: IconNode,
	view: View,
	{ keywords, blank, fromUrl, into, ...rest }: Options = {}
): ElementType => ({
	type,
	meta: { name, icon, group, keywords },
	view,
	size: [2, 2],
	fields: [],
	...rest,
	create: { blank, fromUrl, into }
});
const embed = (type: string, name: string, icon: IconNode, fromUrl: RegExp, keywords: string) =>
	el(type, name, icon, 'embed', {
		keywords,
		fromUrl,
		size: [4, 2],
		fields: [address()],
		blank: { provider: type }
	});
const plays = (type: string, name: string, keywords = '') =>
	el(type, name, AudioLines, 'stub', {
		keywords: `music songs listening scrobbles ${keywords}`,
		size: [4, 3],
		rows: true,
		summary: 'user',
		fields: [user('User name'), count]
	});
const in_ = (name: string, make: () => ElementType[]) => ((group = name), make());

export const allElements: ElementType[] = [
	...in_('Basics', () => [
		el('link', 'Link', Link, 'link', {
			keywords: 'url website bookmark',
			fields: [address()]
		}),
		el('text', 'Text', StickyNote, 'text', {
			keywords: 'note paragraph words markdown',
			size: [4, 2],
			blank: { text: '', format: 'markdown' }
		}),
		el('image', 'Image', Image, 'image', {
			keywords: 'photo picture',
			fromUrl: /\.(png|jpe?g|webp|avif)(\?.*)?$/i,
			fields: [
				{
					key: 'alt',
					label: 'Description',
					kind: 'text',
					placeholder: "For people who can't see it"
				},
				{ key: 'uri', label: 'Opens', kind: 'url', placeholder: 'Nothing', more: true }
			]
		}),
		el('button', 'Button', MousePointerClick, 'button', {
			keywords: 'cta call to action link',
			size: [2, 1],
			fields: [address()]
		}),
		el('section', 'Heading', Heading, 'heading', {
			keywords: 'title section divider',
			size: [8, 1],
			blank: { text: '', format: 'plain' }
		}),
		el('mapLocation', 'Map', MapPin, 'map', {
			keywords: 'location place city where',
			fits: 'grid',
			fromUrl: /(google\.[a-z.]+\/maps|maps\.apple\.com|openstreetmap\.org)/,
			blank: { name: 'Kyoto', place: 'Kyoto, Japan', zoom: 'city', marker: true, style: 'auto' },
			fields: [
				{
					key: 'place',
					label: 'Place',
					kind: 'text',
					placeholder: 'Search a place',
					required: true
				},
				{
					key: 'zoom',
					label: 'Zoom',
					kind: 'choice',
					options: [
						['street', 'Street'],
						['city', 'City'],
						['region', 'Region'],
						['country', 'Country']
					]
				},
				{ key: 'marker', label: 'Show a pin', kind: 'toggle' },
				{
					key: 'style',
					label: 'Map colours',
					kind: 'select',
					more: true,
					options: [
						['auto', 'Follow the page'],
						['light', 'Light'],
						['dark', 'Dark']
					]
				},
				{ key: 'interactive', label: 'Visitors can move the map', kind: 'toggle', more: true },
				{ key: 'uri', label: 'Opens', kind: 'url', placeholder: 'Nothing', more: true }
			]
		})
	]),
	...in_('Utilities', () => [
		el('clock', 'Clock', Clock, 'clock', {
			keywords: 'time timezone',
			size: [2, 1],
			blank: { timezone: 'Asia/Tokyo' },
			fields: [
				{
					key: 'timezone',
					label: 'Time zone',
					kind: 'select',
					options: zones.map((zone) => [zone, zone.replace('_', ' ')])
				}
			]
		}),
		el('countdown', 'Countdown', Hourglass, 'countdown', {
			keywords: 'date days until launch',
			size: [2, 1],
			blank: { target: '2027-03-20T09:00:00.000Z' },
			fields: [{ key: 'target', label: 'Date', kind: 'date' }]
		}),
		el('timer', 'Timer', Timer, 'stub', {
			keywords: 'stopwatch time since',
			size: [2, 1],
			fields: [{ key: 'since', label: 'Counting from', kind: 'date' }]
		}),
		el('vcard', 'Contact card', Contact, 'stub', {
			keywords: 'vcard phone email address save',
			size: [2, 1],
			title: 'Save my contact',
			fields: [
				{ key: 'email', label: 'Email', kind: 'text' },
				{ key: 'phone', label: 'Phone', kind: 'text' }
			]
		})
	]),
	...in_('Media', () => [
		embed('youtubeVideo', 'YouTube', Play, /(youtube\.com\/watch|youtu\.be\/)/, 'video'),
		el('video', 'Video', Video, 'embed', {
			keywords: 'movie clip mp4',
			size: [4, 2],
			fromUrl: /\.(mp4|webm|mov)(\?.*)?$/i,
			fields: [address()],
			blank: { provider: 'video' }
		}),
		el('gif', 'GIF', ImagePlay, 'image', {
			keywords: 'giphy tenor animation',
			fromUrl: /(giphy\.com|tenor\.com|\.gif(\?.*)?$)/i
		}),
		embed('spotify', 'Spotify', Music, /open\.spotify\.com\//, 'music song album playlist podcast'),
		embed('appleMusic', 'Apple Music', Music, /music\.apple\.com\//, 'music song album playlist'),
		embed('bandcamp', 'Bandcamp', Disc3, /bandcamp\.com/, 'music album'),
		embed('soundcloud', 'SoundCloud', Waves, /soundcloud\.com\//, 'music track'),
		embed('plyrfm', 'plyr.fm', Podcast, /plyr\.fm\//, 'music track audio'),
		el('blueskyMedia', 'Bluesky media', Image, 'image', { keywords: 'photo video post' }),
		el('album', 'Photo gallery', Images, 'stub', {
			keywords: 'photos pictures album grain',
			fits: 'grid',
			size: [4, 4],
			title: 'Gallery',
			fields: [
				{
					key: 'source',
					label: 'Photos from',
					kind: 'select',
					options: [
						['grain', 'A Grain gallery'],
						['upload', 'Uploads']
					]
				},
				{
					key: 'layout',
					label: 'Layout',
					kind: 'choice',
					options: [
						['grid', 'Grid'],
						['row', 'Row'],
						['stack', 'Stack']
					]
				},
				{ key: 'captions', label: 'Show captions', kind: 'toggle', more: true }
			]
		}),
		el('secretImage', 'Secret image', Lock, 'stub', {
			keywords: 'hidden reveal blur photo',
			fields: []
		}),
		embed(
			'livestreamEmbed',
			'Livestream',
			Tv,
			/(stream\.place|twitch\.tv)\//,
			'stream live video twitch'
		),
		el('latestLivestream', 'Latest livestream', Radio, 'stub', {
			keywords: 'stream live',
			size: [4, 2],
			summary: 'handle',
			fields: [account()]
		}),
		plays('lastfmRecentTracks', 'Last.fm recent tracks', 'lastfm'),
		plays('lastfmTopTracks', 'Last.fm top tracks', 'lastfm'),
		plays('lastfmTopAlbums', 'Last.fm top albums', 'lastfm'),
		el('lastfmProfile', 'Last.fm profile', UserRound, 'stub', {
			keywords: 'music lastfm',
			summary: 'user',
			fields: [user('User name')],
			fromUrl: /last\.fm\/user\/([^/?#]+)/,
			into: 'user'
		}),
		el('listenbrainzNowPlaying', 'ListenBrainz now playing', AudioLines, 'stub', {
			keywords: 'music listening',
			size: [4, 1],
			summary: 'user',
			fields: [user('User name')]
		}),
		plays('listenbrainzRecentListens', 'ListenBrainz recent listens'),
		plays('listenbrainzTopArtists', 'ListenBrainz top artists'),
		plays('listenbrainzTopAlbums', 'ListenBrainz top albums'),
		plays('listenbrainzTopSongs', 'ListenBrainz top songs'),
		plays('recentTealFMPlays', 'teal.fm plays', 'teal'),
		plays('recentRockskyPlays', 'Rocksky plays'),
		el('recentPopfeedReviews', 'Popfeed reviews', Star, 'stub', {
			keywords: 'movies books games ratings',
			size: [4, 3],
			rows: true,
			fields: [count]
		}),
		el('statusphere', 'Status', Smile, 'stub', {
			keywords: 'emoji mood statusphere',
			size: [1, 1],
			fields: []
		}),
		el('derakkumaProfile', 'Derakkuma profile', Trophy, 'stub', {
			keywords: 'rhythm game maimai',
			summary: 'user',
			fields: [user('Player')]
		}),
		el('derakkumaBests', 'Derakkuma bests', Trophy, 'stub', {
			keywords: 'rhythm game scores',
			size: [4, 3],
			rows: true,
			summary: 'user',
			fields: [user('Player')]
		}),
		el('derakkumaCircle', 'Derakkuma circle', Trophy, 'stub', {
			keywords: 'rhythm game',
			summary: 'user',
			fields: [user('Player')]
		}),
		el('recentDerakkumaPlays', 'Derakkuma plays', Trophy, 'stub', {
			keywords: 'rhythm game',
			size: [4, 3],
			rows: true,
			summary: 'user',
			fields: [user('Player'), count]
		})
	]),
	...in_('Social', () => [
		el('blueskyPost', 'Bluesky post', MessageCircle, 'stub', {
			keywords: 'skeet tweet',
			size: [4, 2],
			summary: 'uri',
			fields: [address('bsky.app/profile/…/post/…')],
			fromUrl: /bsky\.app\/profile\/[^/]+\/post\//
		}),
		el('blueskyProfile', 'Bluesky profile', UserRound, 'stub', {
			keywords: 'account follow',
			summary: 'handle',
			fields: [account()],
			fromUrl: /bsky\.app\/profile\/([^/?#]+)\/?$/,
			into: 'handle'
		}),
		el('blueskyFeed', 'Bluesky feed', Rss, 'stub', {
			keywords: 'posts timeline',
			size: [4, 4],
			rows: true,
			summary: 'uri',
			fields: [address('bsky.app/profile/…/feed/…'), count],
			fromUrl: /bsky\.app\/profile\/[^/]+\/feed\//
		}),
		el('latestPost', 'Latest post', MessageCircle, 'stub', {
			keywords: 'bluesky newest',
			size: [4, 2],
			fields: [{ key: 'replies', label: 'Include replies', kind: 'toggle' }]
		}),
		el('bigsocial', 'Big social icon', Share2, 'stub', {
			keywords: 'instagram youtube tiktok mastodon github icon',
			fits: 'grid',
			summary: 'uri',
			fields: [address('instagram.com/you')],
			fromUrl: /(instagram\.com|tiktok\.com|x\.com|twitter\.com|linkedin\.com|mastodon\.social)\//
		}),
		el('friends', 'Friends', Users, 'stub', {
			keywords: 'people accounts avatars',
			size: [4, 2],
			title: 'Friends',
			fields: [
				{
					key: 'handles',
					label: 'Accounts',
					kind: 'text',
					placeholder: 'Handles, separated by spaces',
					required: true
				}
			]
		}),
		el('guestbook', 'Guestbook', BookOpen, 'stub', {
			keywords: 'comments visitors sign',
			size: [4, 4],
			rows: true,
			title: 'Guestbook',
			fields: [count]
		}),
		el('event', 'Event', CalendarDays, 'stub', {
			keywords: 'calendar rsvp meetup',
			size: [4, 2],
			summary: 'uri',
			fields: [address('atmo.rsvp/…')],
			fromUrl: /(atmo\.rsvp|smokesignal\.events)\//
		}),
		el('upcomingEvents', 'Upcoming events', CalendarDays, 'stub', {
			keywords: 'calendar rsvp meetup list',
			size: [4, 4],
			rows: true,
			title: 'Upcoming events',
			blank: { from: 'own', count: '3', layout: 'list', images: true },
			fields: [
				{
					key: 'from',
					label: 'Events',
					kind: 'select',
					options: [
						['own', 'I host'],
						['going', "I'm going to"],
						['both', 'Both'],
						['account', 'Of another account']
					]
				},
				count,
				{
					key: 'layout',
					label: 'Layout',
					kind: 'choice',
					options: [
						['list', 'List'],
						['cards', 'Cards'],
						['compact', 'Compact']
					]
				},
				{ key: 'images', label: 'Show pictures', kind: 'toggle' },
				{ ...account('Account', false), more: true },
				{ key: 'place', label: 'Show the place', kind: 'toggle', more: true },
				{ key: 'past', label: 'Keep past events', kind: 'toggle', more: true },
				{ key: 'empty', label: 'Hide when there are none', kind: 'toggle', more: true }
			]
		}),
		el('upcomingRsvps', 'My RSVPs', CalendarDays, 'stub', {
			keywords: 'events going calendar',
			size: [4, 3],
			rows: true,
			title: 'Going to',
			fields: [count]
		}),
		el('githubProfile', 'GitHub profile', GitBranch, 'stub', {
			keywords: 'code repos developer',
			size: [4, 2],
			summary: 'user',
			fields: [
				user('User name'),
				{ key: 'graph', label: 'Show the contribution graph', kind: 'toggle' }
			],
			fromUrl: /github\.com\/([\w-]+)\/?$/,
			into: 'user'
		}),
		el('githubContributors', 'GitHub contributors', GitBranch, 'stub', {
			keywords: 'code repo developers people',
			size: [4, 2],
			summary: 'repo',
			blank: { layout: 'grid', count: '10', names: false, bots: false },
			fromUrl: /github\.com\/([\w-]+\/[\w.-]+)\/?$/,
			into: 'repo',
			fields: [
				{
					key: 'repo',
					label: 'Repository',
					kind: 'text',
					placeholder: 'owner/name',
					required: true
				},
				{
					key: 'layout',
					label: 'Layout',
					kind: 'choice',
					options: [
						['grid', 'Grid'],
						['row', 'Row'],
						['list', 'List']
					]
				},
				count,
				{ key: 'names', label: 'Show names', kind: 'toggle' },
				{ key: 'bots', label: 'Include bots', kind: 'toggle', more: true },
				{ key: 'commits', label: 'Show commit counts', kind: 'toggle', more: true },
				{
					key: 'sort',
					label: 'Order',
					kind: 'select',
					more: true,
					options: [
						['commits', 'Most commits first'],
						['recent', 'Most recent first']
					]
				}
			]
		}),
		el('germDM', 'Germ DM', MessagesSquare, 'stub', {
			keywords: 'message chat contact',
			size: [2, 1],
			fields: []
		}),
		el('buttondown', 'Newsletter', Mail, 'stub', {
			keywords: 'buttondown email subscribe signup',
			size: [4, 2],
			title: 'Subscribe',
			summary: 'user',
			fields: [user('Buttondown name')],
			fromUrl: /buttondown\.(com|email)\/([\w-]+)/
		}),
		el('kickstarter', 'Kickstarter', Rocket, 'stub', {
			keywords: 'crowdfunding project',
			size: [4, 2],
			summary: 'uri',
			fields: [address('kickstarter.com/projects/…')],
			fromUrl: /kickstarter\.com\/projects\//
		}),
		el('producthunt', 'Product Hunt', Rocket, 'stub', {
			keywords: 'launch upvote',
			size: [2, 1],
			summary: 'uri',
			fields: [address('producthunt.com/products/…')],
			fromUrl: /producthunt\.com\//
		}),
		el('baserowForm', 'Baserow form', FormInput, 'stub', {
			keywords: 'survey contact form',
			fits: 'grid',
			size: [4, 4],
			summary: 'uri',
			fields: [address('baserow.io/form/…')],
			fromUrl: /baserow\.io\/form\//
		}),
		el('kichRecipe', 'Kich recipe', ChefHat, 'stub', {
			keywords: 'cooking food',
			summary: 'uri',
			fields: [address('kich.io/…')],
			fromUrl: /kich\.io\//
		}),
		el('kichRecipeCollection', 'Kich recipe collection', ChefHat, 'stub', {
			keywords: 'cooking food cookbook',
			size: [4, 3],
			rows: true,
			summary: 'uri',
			fields: [address('kich.io/…')]
		}),
		el('kichCookingLog', 'Kich cooking log', ChefHat, 'stub', {
			keywords: 'cooking food diary',
			size: [4, 3],
			rows: true,
			fields: [count]
		}),
		el('sembleCollection', 'Semble collection', Bookmark, 'stub', {
			keywords: 'links bookmarks reading',
			size: [4, 3],
			rows: true,
			summary: 'uri',
			fields: [address('semble.so/…')],
			fromUrl: /semble\.so\//
		}),
		el('atprotocollections', 'My records', Database, 'stub', {
			keywords: 'collections data apps account',
			size: [4, 2],
			fields: []
		}),
		el('bufoStatus', 'Bufo status', Smile, 'stub', {
			keywords: 'frog emoji mood',
			size: [1, 1],
			fields: []
		}),
		el('rpgActor', 'RPG character', Swords, 'stub', { keywords: 'game sprite avatar', fields: [] }),
		el('npmxLikes', 'npmx likes', Heart, 'stub', {
			keywords: 'npm packages javascript',
			size: [4, 3],
			rows: true,
			fields: [count]
		}),
		el('npmxLikesLeaderboard', 'npmx leaderboard', Package, 'stub', {
			keywords: 'npm packages javascript',
			size: [4, 3],
			rows: true,
			fields: [count]
		}),
		el('margin', 'Margin highlights', Highlighter, 'stub', {
			keywords: 'annotations bookmarks reading quotes',
			size: [4, 3],
			rows: true,
			fields: [
				{
					key: 'kind',
					label: 'Show',
					kind: 'choice',
					options: [
						['highlight', 'Highlights'],
						['annotation', 'Notes'],
						['bookmark', 'Bookmarks']
					]
				},
				count
			]
		}),
		el('roomy-chat', 'Roomy chat', MessagesSquare, 'stub', {
			keywords: 'community chat room',
			size: [4, 2],
			summary: 'uri',
			fields: [address('roomy.space/…')],
			fromUrl: /roomy\.(space|chat)\//
		}),
		el('skyboard', 'Skyboard', Kanban, 'stub', {
			keywords: 'kanban tasks board',
			size: [4, 3],
			summary: 'uri',
			fields: [address('skyboard.dev/…')],
			fromUrl: /skyboard\.dev\//
		})
	]),
	...in_('Content', () => [
		el('rss', 'RSS feed', Rss, 'stub', {
			keywords: 'blog news articles atom',
			size: [4, 3],
			rows: true,
			title: 'Latest',
			summary: 'uri',
			fields: [address('example.com/feed.xml'), count],
			fromUrl: /(\/feed\/?$|\/rss\/?$|\.xml$|\.rss$)/
		}),
		el('publicationList', 'Blog posts', Newspaper, 'stub', {
			keywords: 'articles writing publication',
			size: [4, 3],
			rows: true,
			title: 'Blog',
			fields: [
				count,
				{
					key: 'view',
					label: 'Layout',
					kind: 'choice',
					options: [
						['list', 'List'],
						['cards', 'Cards'],
						['compact', 'Compact']
					]
				}
			]
		})
	]),
	...in_('Visual', () => [
		el('draw', 'Drawing', Pencil, 'stub', {
			keywords: 'sketch doodle paint',
			fits: 'grid',
			fields: []
		}),
		el('fluid-text', 'Fluid text', Type, 'heading', {
			keywords: 'big animated title effect',
			fits: 'grid',
			size: [4, 2],
			blank: { text: '', format: 'plain', fluid: true }
		})
	]),
	...in_('Games', () => [
		el('dino-game', 'Dino game', Gamepad2, 'stub', {
			keywords: 'play jump',
			fits: 'grid',
			size: [4, 2],
			fields: []
		}),
		el('tetris', 'Tetris', Gamepad2, 'stub', {
			keywords: 'play blocks',
			fits: 'grid',
			size: [2, 4],
			fields: []
		})
	])
];

/** What another app might allow: a few of the shared types and one of its own. */
export const socialElements: ElementType[] = [
	...allElements.filter((entry) =>
		[
			'link',
			'text',
			'image',
			'button',
			'youtubeVideo',
			'blueskyPost',
			'blueskyProfile',
			'event',
			'upcomingEvents'
		].includes(entry.type)
	),
	...in_('atmo.social', () => [
		el('social.atmo.tile', 'Mini app', Code, 'stub', {
			keywords: 'tile game app',
			fits: 'grid',
			size: [4, 4],
			summary: 'uri',
			fields: [address('apps.atmo.tools/app/…')],
			fromUrl: /apps\.atmo\.tools\/app\//
		}),
		el('social.atmo.group', 'Group', Users, 'stub', {
			keywords: 'community members',
			size: [4, 2],
			summary: 'handle',
			fields: [account('Group')]
		})
	])
];
export const hosts = { page: allElements, social: socialElements };

/** The content a new element of this type is stored with. */
export function contentOf(entry: ElementType): { $type: string; [key: string]: unknown } {
	const blank = entry.create.blank ?? {};
	const $type = {
		link: 'page.atmo.content#link',
		button: 'page.atmo.content#link',
		text: 'page.atmo.content#text',
		heading: 'page.atmo.content#text',
		image: 'page.atmo.content#image',
		map: 'page.atmo.content#location',
		embed: 'page.atmo.content#embed',
		clock: 'page.atmo.card#clock',
		countdown: 'page.atmo.card#countdown',
		stub: `page.atmo.card#${entry.type}`
	}[entry.view];
	// The type is kept beside the content where several share one content type.
	return { $type, as: entry.type, ...blank };
}

export type SectionType = {
	id: string;
	name: string;
	icon: IconNode;
	group: string;
	keywords?: string;
};
export const sectionTypes: SectionType[] = [
	{ id: 'grid', name: 'Cards', icon: LayoutGrid, group: 'Layout', keywords: 'bento grid blocks' },
	{
		id: 'links',
		name: 'Links',
		icon: List,
		group: 'Layout',
		keywords: 'list linktree rows buttons'
	},
	{ id: 'text', name: 'Text', icon: Type, group: 'Layout', keywords: 'paragraph about writing' },
	{ id: 'posts', name: 'Posts', icon: Rss, group: 'Lists', keywords: 'bluesky feed latest' },
	{
		id: 'blog',
		name: 'Blog',
		icon: Newspaper,
		group: 'Lists',
		keywords: 'articles writing publication'
	},
	{
		id: 'events',
		name: 'Events',
		icon: CalendarDays,
		group: 'Lists',
		keywords: 'calendar upcoming rsvp'
	}
];
