/**
 * Card metadata from Blento's card definitions (name, icon, group, keywords, sizes, blank
 * settings), recorded from its `cards.test.ts`. Data only: the kit holds no card components.
 */
export const META: Record<
	string,
	{
		name?: string;
		icon?: string;
		groups?: string[];
		keywords?: string[];
		minW?: number;
		maxW?: number;
		minH?: number;
		maxH?: number;
		canResize?: boolean;
		defaultColor?: string;
		blank?: Record<string, unknown>;
		size?: { w: number; h: number; mobileW: number; mobileH: number };
	}
> = {
	'apple-music-embed': {
		name: 'Apple Music Embed',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026-.747.043-1.49.123-2.193.4-1.336.53-2.3 1.452-2.865 2.78-.192.448-.292.925-.363 1.408-.056.392-.088.785-.1 1.18 0 .032-.007.062-.01.093v12.223c.01.14.017.283.027.424.05.815.154 1.624.497 2.373.65 1.42 1.738 2.353 3.234 2.802.42.127.856.187 1.293.228.555.053 1.11.06 1.667.06h11.03a12.5 12.5 0 001.57-.1c.822-.106 1.596-.35 2.295-.81a5.046 5.046 0 001.88-2.207c.186-.42.293-.87.37-1.324.113-.675.138-1.358.137-2.04-.002-3.8 0-7.595-.003-11.393zm-6.423 3.99v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.042-1.8-.6-1.965-1.483-.18-.965.46-1.97 1.553-2.142.238-.037.48-.065.72-.082.39-.03.78-.056 1.168-.1.207-.02.357-.127.404-.334a1.14 1.14 0 00.025-.26V9.97a.48.48 0 00-.357-.47c-.107-.033-.218-.06-.33-.073-.565-.065-1.13-.118-1.696-.18l-3.535-.38c-.043-.004-.088-.005-.13 0a.334.334 0 00-.32.334c-.003.06 0 .12 0 .18v7.63c0 .4-.046.793-.216 1.16-.293.635-.792 1.03-1.466 1.205-.32.082-.647.136-.978.152-.93.043-1.764-.585-1.95-1.443-.2-.924.39-1.893 1.397-2.1.36-.073.724-.118 1.088-.158.274-.03.55-.06.82-.105.164-.027.3-.1.367-.27a.77.77 0 00.048-.268V7.762c0-.282.07-.53.275-.735a1.09 1.09 0 01.49-.282c.333-.093.674-.143 1.012-.18l3.384-.38c.56-.063 1.12-.123 1.68-.187.321-.037.642-.063.96-.04.37.03.658.2.86.518.088.138.135.292.148.453.016.224.02.448.02.672v2.533z"/></svg>',
		groups: ['Media'],
		keywords: ['music', 'apple', 'playlist', 'album'],
		minW: 4,
		minH: 5,
		canResize: true,
		blank: {},
		size: {
			w: 4,
			h: 5,
			mobileW: 8,
			mobileH: 10
		}
	},
	atprotocollections: {
		name: 'Atmosphere Collections',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0v3.75C20.25 16.153 16.556 18 12 18s-8.25-1.847-8.25-4.125v-3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125" /></svg>',
		groups: ['Social'],
		keywords: ['atproto', 'bluesky', 'records', 'pds', 'data'],
		blank: {},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 4
		}
	},
	'bandcamp-embed': {
		name: 'Bandcamp Embed',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M0 18.75l7.437-13.5H24l-7.438 13.5H0z"/></svg>',
		groups: ['Media'],
		keywords: ['music', 'album', 'track', 'bandcamp', 'audio', 'artist'],
		minW: 3,
		minH: 4,
		canResize: true,
		blank: {},
		size: {
			w: 4,
			h: 5,
			mobileW: 8,
			mobileH: 10
		}
	},
	bigsocial: {
		name: 'Social Icon',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" /></svg>',
		groups: ['Social'],
		keywords: [
			'twitter',
			'instagram',
			'tiktok',
			'youtube',
			'github',
			'discord',
			'linkedin',
			'mastodon',
			'kickstarter'
		],
		minW: 2,
		minH: 2,
		defaultColor: 'base',
		blank: {
			href: '',
			platform: ''
		},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	blueskyFeed: {
		name: 'Bluesky Feed',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M6.335 3.836a47.2 47.2 0 0 1 5.354 4.94c.088.093.165.18.232.26a18 18 0 0 1 .232-.26 47.2 47.2 0 0 1 5.355-4.94C18.882 2.687 21.46 1.37 22.553 2.483c.986 1.003.616 4.264.305 5.857-.567 2.902-2.018 4.274-3.703 4.542 2.348.386 4.678 1.96 3.13 5.602-1.97 4.636-7.065 1.763-9.795-.418a3 3 0 0 1-.18-.15 3 3 0 0 1-.18.15c-2.73 2.18-7.825 5.054-9.795.418-1.548-3.643.782-5.216 3.13-5.602C3.98 12.631 2.529 11.26 1.962 8.357c-.311-1.593-.681-4.854.305-5.857C3.361 1.37 5.94 2.687 6.335 3.836Z" /></svg>',
		groups: ['Social'],
		keywords: ['bsky', 'atproto', 'feed', 'timeline', 'posts'],
		minW: 4,
		minH: 4,
		blank: {},
		size: {
			w: 4,
			h: 6,
			mobileW: 8,
			mobileH: 10
		}
	},
	blueskyMedia: {
		name: 'Bluesky Media',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 0 1-1.125-1.125M3.375 19.5h1.5C5.496 19.5 6 18.996 6 18.375m-3.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-1.5A1.125 1.125 0 0 1 18 18.375M20.625 4.5H3.375m17.25 0c.621 0 1.125.504 1.125 1.125M20.625 4.5h-1.5C18.504 4.5 18 5.004 18 5.625m3.75 0v1.5c0 .621-.504 1.125-1.125 1.125M3.375 4.5c-.621 0-1.125.504-1.125 1.125M3.375 4.5h1.5C5.496 4.5 6 5.004 6 5.625m-3.75 0v1.5c0 .621.504 1.125 1.125 1.125m0 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m1.5-3.75C5.496 8.25 6 7.746 6 7.125v-1.5M4.875 8.25C5.496 8.25 6 8.754 6 9.375v1.5m0-5.25v5.25m0-5.25C6 5.004 6.504 4.5 7.125 4.5h9.75c.621 0 1.125.504 1.125 1.125m1.125 2.625h1.5m-1.5 0A1.125 1.125 0 0 1 18 7.125v-1.5m1.125 2.625c-.621 0-1.125.504-1.125 1.125v1.5m2.625-2.625c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125M18 5.625v5.25M7.125 12h9.75m-9.75 0A1.125 1.125 0 0 1 6 10.875M7.125 12C6.504 12 6 12.504 6 13.125m0-2.25C6 11.496 5.496 12 4.875 12M18 10.875c0 .621-.504 1.125-1.125 1.125M18 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m-12 5.25v-5.25m0 5.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125m-12 0v-1.5c0-.621-.504-1.125-1.125-1.125M18 18.375v-5.25m0 5.25v-1.5c0-.621.504-1.125 1.125-1.125M18 13.125v1.5c0 .621.504 1.125 1.125 1.125M18 13.125c0-.621.504-1.125 1.125-1.125M6 13.125v1.5c0 .621-.504 1.125-1.125 1.125M6 13.125C6 12.504 5.496 12 4.875 12m-1.5 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M19.125 12h1.5m0 0c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h1.5m14.25 0h1.5" /></svg>',
		groups: ['Media'],
		keywords: ['bsky', 'atproto', 'media', 'feed', 'video', 'image', 'photo'],
		blank: {},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	blueskyPost: {
		name: 'Bluesky Post',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" /></svg>',
		groups: ['Social'],
		keywords: ['skeet', 'bsky', 'atproto', 'post'],
		minW: 4,
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 8
		}
	},
	bufoStatus: {
		name: 'Bufo Status',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15.182 15.182a4.5 4.5 0 0 1-6.364 0M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75Zm-.375 0h.008v.015h-.008V9.75Zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75Zm-.375 0h.008v.015h-.008V9.75Z" /></svg>',
		groups: ['Social'],
		keywords: ['bufo', 'status', 'emoji', 'mood', 'zzstoatzz'],
		minW: 2,
		minH: 1,
		blank: {},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 2
		}
	},
	button: {
		name: 'Button',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15.042 21.672 13.684 16.6m0 0-2.51 2.225.569-9.47 5.227 7.917-3.286-.672ZM12 2.25V4.5m5.834.166-1.591 1.591M20.25 10.5H18M7.757 14.743l-1.59 1.59M6 10.5H3.75m4.007-4.243-1.59-1.59" /></svg>',
		groups: ['Utilities'],
		keywords: ['cta', 'action', 'click', 'link'],
		minW: 2,
		maxW: 8,
		minH: 1,
		maxH: 4,
		defaultColor: 'transparent',
		blank: {
			text: 'Click me'
		},
		size: {
			w: 2,
			h: 1,
			mobileW: 4,
			mobileH: 2
		}
	},
	clock: {
		name: 'Clock',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>',
		groups: ['Utilities'],
		keywords: ['time', 'timezone', 'watch'],
		minW: 4,
		blank: {
			timezone: 'Europe/Berlin'
		},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 3
		}
	},
	countdown: {
		name: 'Countdown',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M19.5 4.5l-1.5 1.5M4.5 4.5l1.5 1.5M12 2.25V3.75M9 2.25h6" /></svg>',
		groups: ['Utilities'],
		keywords: ['timer', 'event', 'date', 'countdown'],
		minW: 4,
		blank: {},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 3
		}
	},
	draw: {
		name: 'Drawing',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" /></svg>',
		groups: ['Visual'],
		keywords: ['paint', 'sketch', 'doodle', 'canvas', 'art'],
		minW: 2,
		minH: 2,
		defaultColor: 'base',
		blank: {
			strokesJson: '[]',
			viewBox: '',
			strokeWidth: 1,
			locked: true
		},
		size: {
			w: 4,
			h: 4,
			mobileW: 4,
			mobileH: 4
		}
	},
	event: {
		name: 'Event',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" /></svg>',
		groups: ['Social'],
		keywords: ['calendar', 'meetup', 'schedule', 'date', 'rsvp', 'atmo', 'smokesignal'],
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 6
		}
	},
	'fluid-text': {
		name: 'Fluid Text',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" /></svg>',
		groups: ['Visual'],
		keywords: ['animated', 'big text', 'headline', 'display'],
		minW: 2,
		defaultColor: 'transparent',
		blank: {
			text: ''
		},
		size: {
			w: 8,
			h: 3,
			mobileW: 8,
			mobileH: 4
		}
	},
	friends: {
		name: 'Friends',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" /></svg>',
		groups: ['Social'],
		keywords: ['friends', 'avatars', 'people', 'community', 'blentos'],
		minW: 2,
		minH: 2,
		defaultColor: 'base',
		blank: {
			friends: []
		},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 4
		}
	},
	gif: {
		name: 'GIF',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M12.75 8.25v7.5m-6-3.75h3v3.75m-3-7.5h3M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z" /></svg>',
		groups: ['Media'],
		keywords: ['animation', 'giphy', 'meme', 'tenor'],
		minW: 1,
		minH: 1,
		defaultColor: 'transparent',
		blank: {
			url: '',
			alt: ''
		},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	githubContributors: {
		name: 'GitHub Contributors',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>',
		groups: ['Social'],
		keywords: ['github', 'contributors', 'open source', 'repository'],
		minW: 2,
		minH: 2,
		defaultColor: 'base',
		blank: {
			owner: '',
			repo: ''
		},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 4
		}
	},
	githubProfile: {
		name: 'GitHub Profile',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>',
		groups: ['Social'],
		keywords: ['developer', 'code', 'repos', 'contributions'],
		minW: 2,
		minH: 2,
		blank: {},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	'grain-gallery': {
		name: 'Grain Gallery',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0 0 22.5 18.75V5.25A2.25 2.25 0 0 0 20.25 3H3.75A2.25 2.25 0 0 0 1.5 5.25v13.5A2.25 2.25 0 0 0 3.75 21ZM16.5 8.25a1.125 1.125 0 1 1-2.25 0 1.125 1.125 0 0 1 2.25 0Z" /></svg>',
		groups: ['Media'],
		keywords: ['grain', 'gallery', 'album', 'photos', 'slideshow', 'images', 'carousel'],
		minW: 4,
		blank: {},
		size: {
			w: 4,
			h: 3,
			mobileW: 8,
			mobileH: 6
		}
	},
	guestbook: {
		name: 'Guestbook',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" /></svg>',
		groups: ['Social'],
		keywords: ['comments', 'visitors', 'message', 'sign'],
		minW: 4,
		minH: 4,
		defaultColor: 'base',
		blank: {
			label: 'Guestbook'
		},
		size: {
			w: 4,
			h: 6,
			mobileW: 8,
			mobileH: 12
		}
	},
	image: {
		name: 'Image',
		icon: '<svg\n\t\t\t\t\txmlns="http://www.w3.org/2000/svg"\n\t\t\t\t\tfill="none"\n\t\t\t\t\tviewBox="0 0 24 24"\n\t\t\t\t\tstroke-width="2"\n\t\t\t\t\tstroke="currentColor"\n\t\t\t\t\tclass="size-4"\n\t\t\t\t>\n\t\t\t\t\t<path\n\t\t\t\t\t\tstroke-linecap="round"\n\t\t\t\t\t\tstroke-linejoin="round"\n\t\t\t\t\t\td="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"\n\t\t\t\t\t/>\n\t\t\t\t</svg>',
		groups: ['Core'],
		keywords: ['photo', 'picture', 'upload', 'png', 'jpg'],
		blank: {
			image: '',
			alt: '',
			href: ''
		},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	latestLivestream: {
		name: 'Latest Livestream',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" /></svg>',
		groups: ['Media'],
		keywords: ['stream', 'stream.place', 'streamplace', 'live', 'broadcast', 'video'],
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 8
		}
	},
	latestPost: {
		name: 'Latest Bluesky Post',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M6.335 3.836a47.2 47.2 0 0 1 5.354 4.94c.088.093.165.18.232.26a18 18 0 0 1 .232-.26 47.2 47.2 0 0 1 5.355-4.94C18.882 2.687 21.46 1.37 22.553 2.483c.986 1.003.616 4.264.305 5.857-.567 2.902-2.018 4.274-3.703 4.542 2.348.386 4.678 1.96 3.13 5.602-1.97 4.636-7.065 1.763-9.795-.418a3 3 0 0 1-.18-.15 3 3 0 0 1-.18.15c-2.73 2.18-7.825 5.054-9.795.418-1.548-3.643.782-5.216 3.13-5.602C3.98 12.631 2.529 11.26 1.962 8.357c-.311-1.593-.681-4.854.305-5.857C3.361 1.37 5.94 2.687 6.335 3.836Z" /></svg>',
		groups: ['Social'],
		keywords: ['bsky', 'atproto', 'recent', 'feed'],
		minW: 4,
		blank: {
			label: ''
		},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 8
		}
	},
	link: {
		name: 'Link',
		icon: '<svg\nxmlns="http://www.w3.org/2000/svg"\nfill="none"\nviewBox="-2 -2 28 28"\nstroke-width="2"\nstroke="currentColor"\nclass="size-4"\n>\n<path\n\tstroke-linecap="round"\n\tstroke-linejoin="round"\n\td="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"\n/>\n</svg>',
		groups: ['Core'],
		keywords: ['url', 'website', 'href', 'webpage'],
		blank: {
			hasFetched: false
		},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	listenbrainzNowPlaying: {
		name: 'ListenBrainz Now Playing',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'scrobble', 'now playing', 'listening', 'listenbrainz', 'brainz'],
		minW: 2,
		minH: 2,
		blank: {},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 3
		}
	},
	listenbrainzRecentListens: {
		name: 'ListenBrainz Recent Listens',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'scrobble', 'listening', 'songs', 'listenbrainz', 'brainz'],
		minW: 3,
		minH: 2,
		blank: {},
		size: {
			w: 4,
			h: 3,
			mobileW: 8,
			mobileH: 6
		}
	},
	livestreamEmbed: {
		blank: {
			href: 'https://stream.place/undefined',
			embed: 'https://stream.place/embed/undefined'
		},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 4
		}
	},
	mapLocation: {
		name: 'Map',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4">\n  <path stroke-linecap="round" stroke-linejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z" />\n</svg>\n',
		groups: ['Core'],
		keywords: ['location', 'place', 'address', 'geo'],
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 8
		}
	},
	margin: {
		name: 'Margin',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" /></svg>',
		groups: ['Social'],
		keywords: ['margin', 'bookmarks', 'annotations', 'highlights', 'reading', 'web'],
		minH: 2,
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 6
		}
	},
	npmxLikes: {
		name: 'npmx Likes',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" /></svg>',
		groups: ['Social'],
		keywords: ['npm', 'package', 'npmx', 'likes'],
		minW: 4,
		blank: {},
		size: {
			w: 4,
			h: 3,
			mobileW: 8,
			mobileH: 6
		}
	},
	'plyr-fm': {
		name: 'Plyr.fm Song',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V4.125A2.25 2.25 0 0 0 17.378 1.9l-7.056 2.018A2.25 2.25 0 0 0 8.69 6.08v7.353m0 0v2.929a2.25 2.25 0 0 1-1.244 2.013L6.07 19.21a1.803 1.803 0 1 1-1.758-3.14l1.88-1.003A2.25 2.25 0 0 0 7.378 13.1v-.065Z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'song', 'plyr', 'plyrfm', 'audio', 'track'],
		minW: 2,
		minH: 2,
		canResize: true,
		blank: {},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 4
		}
	},
	'plyr-fm-collection': {
		name: 'Plyr.fm Playlist / Album',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V4.125A2.25 2.25 0 0 0 17.378 1.9l-7.056 2.018A2.25 2.25 0 0 0 8.69 6.08v7.353m0 0v2.929a2.25 2.25 0 0 1-1.244 2.013L6.07 19.21a1.803 1.803 0 1 1-1.758-3.14l1.88-1.003A2.25 2.25 0 0 0 7.378 13.1v-.065Z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'playlist', 'album', 'plyr', 'plyrfm', 'collection'],
		minW: 2,
		minH: 3,
		canResize: true,
		blank: {},
		size: {
			w: 4,
			h: 5,
			mobileW: 8,
			mobileH: 10
		}
	},
	publicationList: {
		name: 'Blog Posts',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>',
		groups: ['Content'],
		keywords: ['articles', 'writing', 'blog', 'posts', 'frontpage'],
		blank: {},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 6
		}
	},
	recentPopfeedReviews: {
		name: 'Movie and TV Reviews',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z" /></svg>',
		groups: ['Media'],
		keywords: ['movies', 'tv', 'film', 'reviews', 'ratings', 'popfeed'],
		minH: 3,
		blank: {},
		size: {
			w: 8,
			h: 3,
			mobileW: 8,
			mobileH: 6
		}
	},
	recentRockskyPlays: {
		name: 'Rocksky Plays',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'scrobble', 'listening', 'songs'],
		minW: 4,
		blank: {},
		size: {
			w: 4,
			h: 3,
			mobileW: 8,
			mobileH: 6
		}
	},
	recentTealFMPlays: {
		name: 'Teal.fm Plays',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'scrobble', 'listening', 'songs'],
		minW: 4,
		blank: {},
		size: {
			w: 4,
			h: 3,
			mobileW: 8,
			mobileH: 6
		}
	},
	rpgActor: {
		name: 'RPG Character',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15.59 14.37a6 6 0 0 1-5.84 7.38v-4.8m5.84-2.58a14.98 14.98 0 0 0 6.16-12.12A14.98 14.98 0 0 0 9.631 8.41m5.96 5.96a14.926 14.926 0 0 1-5.841 2.58m-.119-8.54a6 6 0 0 0-7.381 5.84h4.8m2.581-5.84a14.927 14.927 0 0 0-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 0 1-2.448-2.448 14.9 14.9 0 0 1 .06-.312m-2.24 2.39a4.493 4.493 0 0 0-1.757 4.306 4.493 4.493 0 0 0 4.306-1.758M16.5 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" /></svg>',
		groups: ['Social'],
		keywords: ['rpg', 'sprite', 'character', 'actor', 'avatar', 'pixel', 'game'],
		minW: 2,
		minH: 1,
		blank: {},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 2
		}
	},
	rssFeed: {
		name: 'RSS Feed',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="size-4"><path d="M6.5 17.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" fill="currentColor"/><path d="M4 11a9 9 0 0 1 9 9" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 6a14 14 0 0 1 14 14" stroke-linecap="round" stroke-linejoin="round"/></svg>',
		groups: ['Content'],
		keywords: ['rss', 'feed', 'atom', 'blog', 'posts', 'podcast'],
		blank: {
			title: '',
			itemCount: 5,
			showDescription: true
		},
		size: {
			w: 4,
			h: 6,
			mobileW: 8,
			mobileH: 10
		}
	},
	section: {
		name: 'Heading',
		icon: '<svg\n\txmlns="http://www.w3.org/2000/svg"\n\tviewBox="0 0 24 24"\n\tfill="none"\n\tstroke="currentColor"\n\tstroke-width="2"\n\tstroke-linecap="round"\n\tstroke-linejoin="round"\n\tclass="size-4"\n\t><path d="M6 12h12" /><path d="M6 20V4" /><path d="M18 20V4" /></svg\n>',
		groups: ['Core'],
		keywords: ['title', 'section', 'header', 'divider'],
		minW: 8,
		maxH: 1,
		canResize: false,
		defaultColor: 'transparent',
		blank: {
			text: 'hello world',
			verticalAlign: 'bottom',
			textSize: 1
		},
		size: {
			w: 8,
			h: 1,
			mobileW: 8,
			mobileH: 2
		}
	},
	sembleCollection: {
		name: 'Semble Collection',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z" /></svg>',
		groups: ['Social'],
		keywords: ['semble', 'collection', 'bookmarks', 'links', 'cards', 'cosmik'],
		minH: 2,
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 6
		}
	},
	'soundcloud-embed': {
		name: 'SoundCloud Embed',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M1.175 12.225c-.051 0-.094.046-.101.1l-.233 2.154.233 2.105c.007.058.05.098.101.098.05 0 .09-.04.099-.098l.255-2.105-.27-2.154c-.009-.054-.045-.1-.094-.1zm-.899.828c-.05 0-.092.04-.1.099L0 14.479l.176 1.291c.008.057.049.097.1.097.048 0 .089-.04.099-.097l.207-1.291-.207-1.327c-.01-.058-.051-.099-.099-.099zm1.83-1.275c-.061 0-.111.049-.119.118l-.219 2.583.219 2.493c.008.07.058.117.119.117.06 0 .11-.047.119-.117l.247-2.493-.247-2.583c-.009-.069-.059-.118-.119-.118zm.945-.563c-.07 0-.124.057-.13.137l-.207 3.127.207 2.531c.006.077.06.135.13.135.069 0 .124-.058.131-.135l.234-2.531-.234-3.127c-.007-.08-.062-.137-.131-.137zm1.027-.244c-.078 0-.142.064-.149.151l-.193 3.357.193 2.547c.007.083.071.147.149.147.078 0 .141-.064.15-.147l.219-2.547-.219-3.357c-.009-.087-.072-.151-.15-.151zm1.04-.069c-.085 0-.157.07-.163.162l-.181 3.357.181 2.547c.006.087.078.158.163.158.083 0 .156-.071.165-.158l.205-2.547-.205-3.357c-.009-.092-.082-.162-.165-.162zm1.046.227c-.092 0-.171.078-.179.176l-.165 3.13.165 2.519c.008.094.087.172.179.172.092 0 .17-.078.179-.172l.187-2.519-.187-3.13c-.009-.098-.087-.176-.179-.176zm1.04-.422c-.099 0-.184.084-.193.189l-.149 3.337.149 2.488c.009.103.094.187.193.187.099 0 .183-.084.192-.187l.169-2.488-.169-3.337c-.009-.105-.094-.189-.192-.189zm1.034-.467c-.106 0-.196.089-.205.198l-.135 3.797.135 2.451c.009.107.099.196.205.196.107 0 .197-.089.207-.196l.151-2.451-.151-3.797c-.01-.109-.1-.198-.207-.198zm1.027-.119c-.114 0-.21.097-.219.213l-.119 3.917.12 2.41c.009.115.105.21.218.21.114 0 .21-.095.22-.21l.135-2.41-.135-3.917c-.009-.116-.105-.213-.219-.213zm1.121.209c-.005-.124-.105-.221-.226-.221-.121 0-.221.097-.226.221l-.108 3.806.109 2.366c.005.122.105.219.226.219.12 0 .22-.097.225-.219l.121-2.366-.121-3.806zm.85-.357c-.128 0-.232.105-.237.236l-.097 4.196.099 2.32c.005.128.108.232.236.232.127 0 .231-.104.237-.232l.108-2.32-.108-4.196c-.006-.131-.11-.236-.237-.236zm.964.018c-.006-.135-.114-.244-.247-.244-.134 0-.241.109-.247.244l-.083 4.293.084 2.276c.005.133.113.241.246.241.133 0 .241-.108.247-.241l.094-2.276-.094-4.293zm.842-.39c-.005-.142-.118-.255-.258-.255-.139 0-.252.113-.257.255l-.083 4.69.084 2.227c.005.139.118.252.257.252.14 0 .253-.113.258-.252l.094-2.227-.094-4.69zm.95-.398c-.005-.145-.124-.262-.269-.262-.146 0-.265.117-.269.262l-.071 5.085.072 2.179c.004.145.123.262.268.262.145 0 .264-.117.269-.262l.083-2.179-.083-5.085zm.886-.498c-.005-.151-.13-.272-.281-.272-.151 0-.276.121-.28.272l-.061 5.578.061 2.13c.005.149.129.272.28.272.151 0 .276-.123.281-.272l.071-2.13-.071-5.578zm.991-.108c-.005-.157-.135-.28-.293-.28-.157 0-.287.123-.292.28l-.06 5.689.061 2.084c.005.155.135.281.292.281.158 0 .288-.126.293-.281l.071-2.084-.072-5.689zm1.142-.165c-.171 0-.31.135-.314.305l-.05 5.541.054 2.04c.004.169.144.305.314.305.169 0 .309-.136.314-.306l.061-2.039-.061-5.541c-.005-.169-.144-.305-.314-.305zm5.738 4.116c-.428 0-.836.087-1.207.243-.247-2.795-2.583-4.991-5.444-4.991-.7 0-1.382.143-1.972.378-.227.092-.291.184-.293.367v9.486c.002.193.146.357.336.376h8.581c1.78 0 3.221-1.453 3.221-3.236 0-1.781-1.441-3.234-3.221-3.234z"/></svg>',
		groups: ['Media'],
		keywords: ['music', 'song', 'playlist', 'track', 'soundcloud', 'audio'],
		minW: 4,
		minH: 4,
		canResize: true,
		blank: {},
		size: {
			w: 4,
			h: 5,
			mobileW: 8,
			mobileH: 10
		}
	},
	'spotify-list-embed': {
		name: 'Spotify Embed',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-4"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" /></svg>',
		groups: ['Media'],
		keywords: ['music', 'song', 'playlist', 'album', 'podcast'],
		minW: 4,
		minH: 5,
		canResize: true,
		blank: {},
		size: {
			w: 4,
			h: 5,
			mobileW: 8,
			mobileH: 10
		}
	},
	statusphere: {
		name: 'Emoji',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15.182 15.182a4.5 4.5 0 0 1-6.364 0M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75Zm-.375 0h.008v.015h-.008V9.75Zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75Zm-.375 0h.008v.015h-.008V9.75Z" /></svg>',
		groups: ['Media'],
		keywords: ['status', 'mood', 'reaction', 'statusphere'],
		blank: {},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	text: {
		name: 'Text',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="size-4"\n\t\t\t\t\t><path\n\t\t\t\t\t\tfill="none"\n\t\t\t\t\t\tstroke="currentColor"\n\t\t\t\t\t\tstroke-linecap="round"\n\t\t\t\t\t\tstroke-linejoin="round"\n\t\t\t\t\t\tstroke-width="2"\n\t\t\t\t\t\td="m15 16l2.536-7.328a1.02 1.02 1 0 1 1.928 0L22 16m-6.303-2h5.606M2 16l4.039-9.69a.5.5 0 0 1 .923 0L11 16m-7.696-3h6.392"\n\t\t\t\t\t/></svg\n\t\t\t\t>',
		groups: ['Core'],
		keywords: ['paragraph', 'note', 'write', 'content', 'description', 'bio'],
		blank: {
			text: 'hello world'
		},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	upcomingEvents: {
		name: 'Upcoming Events',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5m-9-6h.008v.008H12v-.008ZM12 15h.008v.008H12V15Zm0 2.25h.008v.008H12v-.008ZM9.75 15h.008v.008H9.75V15Zm0 2.25h.008v.008H9.75v-.008ZM7.5 15h.008v.008H7.5V15Zm0 2.25h.008v.008H7.5v-.008Zm6.75-4.5h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V15Zm0 2.25h.008v.008h-.008v-.008Zm2.25-4.5h.008v.008H16.5v-.008Zm0 2.25h.008v.008H16.5V15Z" /></svg>',
		groups: ['Social'],
		keywords: ['events', 'hosting', 'calendar', 'upcoming'],
		minW: 2,
		minH: 3,
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 6
		}
	},
	upcomingRsvps: {
		name: 'Upcoming RSVPs',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" /></svg>',
		groups: ['Social'],
		keywords: ['rsvp', 'attending', 'going', 'interested', 'events'],
		minW: 2,
		minH: 3,
		blank: {},
		size: {
			w: 4,
			h: 4,
			mobileW: 8,
			mobileH: 6
		}
	},
	vcard: {
		name: 'vCard',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Zm6-10.125a1.875 1.875 0 1 1-3.75 0 1.875 1.875 0 0 1 3.75 0Zm1.294 6.336a6.721 6.721 0 0 1-3.17.789 6.721 6.721 0 0 1-3.168-.789 3.376 3.376 0 0 1 6.338 0Z" /></svg>',
		groups: ['Social'],
		keywords: ['contact', 'phone', 'email', 'address', 'business card'],
		blank: {
			vcard: 'BEGIN:VCARD\nVERSION:4.0\nEND:VCARD',
			displayName: ''
		},
		size: {
			w: 2,
			h: 2,
			mobileW: 4,
			mobileH: 4
		}
	},
	video: {
		name: 'Video',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25h-9A2.25 2.25 0 0 0 2.25 7.5v9a2.25 2.25 0 0 0 2.25 2.25Z" /></svg>',
		groups: ['Media'],
		keywords: ['video', 'mp4', 'clip', 'movie', 'upload'],
		blank: {
			video: null,
			href: ''
		},
		size: {
			w: 4,
			h: 4,
			mobileW: 4,
			mobileH: 4
		}
	},
	youtubeVideo: {
		name: 'YouTube Video',
		icon: '<svg xmlns="http://www.w3.org/2000/svg" class="h-3" viewBox="0 0 256 180"\n\t\t\t><path\n\t\t\t\tfill="currentColor"\n\t\t\t\td="M250.346 28.075A32.18 32.18 0 0 0 227.69 5.418C207.824 0 127.87 0 127.87 0S47.912.164 28.046 5.582A32.18 32.18 0 0 0 5.39 28.24c-6.009 35.298-8.34 89.084.165 122.97a32.18 32.18 0 0 0 22.656 22.657c19.866 5.418 99.822 5.418 99.822 5.418s79.955 0 99.82-5.418a32.18 32.18 0 0 0 22.657-22.657c6.338-35.348 8.291-89.1-.164-123.134"\n\t\t\t/><path fill="currentColor" class="invert" d="m102.421 128.06l66.328-38.418l-66.328-38.418z" /></svg\n\t\t>',
		groups: ['Media'],
		keywords: ['video', 'yt', 'stream', 'watch'],
		blank: {},
		size: {
			w: 4,
			h: 2,
			mobileW: 8,
			mobileH: 4
		}
	}
};
