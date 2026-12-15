import {
	readBookskyLook,
	type StickerBookItem,
	type StickerBookValue,
	type StickerMaterial
} from '#lib/stickers.js';
import { bookskyDesigns } from './sticker-fixtures.js';

// Real public Bluemoji records from the "My Cool Stickers" account (@mycoolstickers.mu.social).
// Nothing is bundled: the pictures load at runtime from the Bluesky CDN by DID and blob CID,
// which never change, with the account's own PDS as the fallback. The book's grants are made
// up from the record keys, because this is a local example with no issuer behind it.
const did = 'did:plc:iyqsj2rnylrnqnn4fmevmh2u';
const pds = 'https://eurosky.social';
const records: [
	rkey: string,
	cid: string,
	blob: string,
	name: string,
	alt: string,
	material?: StickerMaterial
][] = [
	[
		'space-cadet-sleep-orbit',
		'bafyreielriuhkgwkwio5ivwwwcovpnhoamwroxtqdc4on46vsofidprpk4',
		'bafkreie3nxrxytddvifc4cpk6d4g4mshx47l2gm6f3nj7deuou5g2ljjhe',
		'Sleep Orbit',
		'A mouse sleeps on a golden crescent moon.',
		'Sparkle'
	],
	[
		'star-catcher',
		'bafyreigpvbh3s3qe2q2bspyadr3eo6mf24zt5eo7bhqwstiuiawhvds37i',
		'bafkreib2u7zsvtmpmqdszti35mocdwkbhqyf66hfpakcbygmk47cjbn3h4',
		'Star Catcher',
		'A mouse astronaut hugs a golden star nearly as big as itself.',
		'Gold'
	],
	[
		'space-cadet-comet-ride',
		'bafyreie3c2zjreanryromfjjdcxmg3bs5isxqi77obxsrdmbrc3exirts4',
		'bafkreibjl3h4gqvfwiwmt357jbhofp5w32grfnwo4evgrlkupuh3gh3boe',
		'Comet Ride',
		'A mouse astronaut rides a bright shooting star.',
		'Holo'
	],
	[
		'space-cadet-hello-earth',
		'bafyreiadvsaduh7ti6rqpvfjooov64kcmpk4da7hufng5jgjcum7gjwgeu',
		'bafkreib3vvlmljryccqmbmgbzwaq2st64kvv4l7hrilp6t6ta762mdgibu',
		'Hello Earth',
		'A mouse astronaut waves through a round spaceship window.',
		'Gloss'
	],
	[
		'zero-gravity',
		'bafyreibugajtxc6v5loyikuhbf7zewfwyqnegnalrdls2kvnitmusag47i',
		'bafkreifp76r5wnlrmosebz6zhculayr5cgmsa3tl23ie23k3chbm7hikq4',
		'Zero Gravity',
		'A mouse in a blue-tinted space helmet floats with its arms spread.',
		'Pearl'
	],
	[
		'tiny-triumphs-yay',
		'bafyreieci2jjttnjlbigicvrialuso6ib55pevel3ppwzf2xjyfd4uevtq',
		'bafkreicucdxwfkxj3z76vha57v2bstuyzxuxykqkxzptrcwd3d2ajnnxhq',
		'Yay',
		'An otter sets off a party popper full of confetti.',
		'Confetti'
	],
	[
		'tiny-triumphs-proud-of-you',
		'bafyreidlvfsfckjhhyzyhvfl2yxjcjg5zmhrwgekxcstwttgiybk3cstn4',
		'bafkreifnpadvn2v5xbfxwlx5mqjk43amvtgtasodmzyfhnyzfdz4qjd2bq',
		'Proud of You',
		'An otter holds out a gold star.',
		'Gloss'
	],
	[
		'tiny-triumphs-thank-you',
		'bafyreidww6tcve6qpnwpvs7edtr2kd5xxzetldcwtt62s4ztflh3no2awq',
		'bafkreice73bu2olkr6hktzq6eo4atg6r4hwyarnyqmmhvzf7w2bp2fn2fm',
		'Thank You',
		'An otter presents an open shell with a pearl inside.',
		'Pearl'
	],
	[
		'tiny-triumphs-new-skill',
		'bafyreibk2bzzlejqcmt6xyliakcoyzszwcwv2suxnxstzcobtfwmrio65e',
		'bafkreihylgtky3c7d32dxsvq7gxesfwgiqj3mhjnlgdocydpkdgkojhgvi',
		'New Skill',
		'An otter balances on a red skateboard.'
	],
	[
		'space-cadet-cosmic-kiss',
		'bafyreify5wpvvm6uxca65jnn4lciqwfrjixxpmbdff2cls4tz3hyqn6elq',
		'bafkreiargttwtlxbst4bgy7lclfv2lstgab4kjyhpqcsqpt63eklbpk7s4',
		'Cosmic Kiss',
		'A mouse astronaut blows a heart-shaped kiss.',
		'Gloss'
	],
	[
		'vinyl-finds',
		'bafyreihpgmgnznrs7vs4fxqzy2ir44mlpiknsyja5v43jqreeheh4dtkim',
		'bafkreibjsku4i4dt6r2z345yv6rkxl3sgoo4tkq5ebu5yngvrm5632sy5i',
		'Vinyl Finds',
		'A sheep hugs a black vinyl record with a red label.',
		'Prismatic'
	],
	[
		'special-delivery',
		'bafyreibwez7ju3uwvlxsfdclhgogwvcbuzwb354qzpylugl56mg3cp2qla',
		'bafkreibdj5cqxxqvubld4sqndridxltql53cqcegx6bmriytur573pd2oy',
		'Special Delivery',
		'A mint green snail carries a gift tied with a red bow.'
	],
	[
		'take-my-heart',
		'bafyreibxubvzkrb2s7zu6c5bt5vcyqnqeafrw5dp3oabf6hn5qhzahg2ne',
		'bafkreif65vd4lq2qbzgupl744kbpl46vs67paaiymesb65a5bdbs2o5jgi',
		'Take My Heart',
		'A pink bunny holds out a bright red heart.',
		'Gloss'
	],
	[
		'tiny-roar',
		'bafyreibwry6bajjxd6z2pitr7ai6khl3lov4nes3rusvxy74yjk7qsz4b4',
		'bafkreihi4j7dlkctng5kbi256xnbiafv4bn7lnpcdliqo5a33x7l4qjlda',
		'Tiny Roar',
		'A green dinosaur with orange spikes opens its mouth for a huge roar.'
	]
];

// Automated browsers get drawn stand-ins, so tests are the same every run and need no network.
// Add `?art=cdn` to see the real pictures there too.
const offline =
	typeof navigator !== 'undefined' &&
	navigator.webdriver &&
	!new URLSearchParams(location.search).has('art');
function standIn(index: number) {
	const hue = (index * 47) % 360;
	const shapes = [
		'M50 8 62 36 92 39 69 59 76 89 50 74 24 89 31 59 8 39 38 36Z',
		'M50 88Q-4 50 13 25Q28 6 50 27Q72 6 87 25Q104 50 50 88Z',
		'M50 10A40 40 0 1 1 49.9 10Z',
		'M14 22H86V78H14Z'
	];
	return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><path d="${shapes[index % shapes.length]}" fill="hsl(${hue} 80% 62%)" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="${shapes[index % shapes.length]}" fill="hsl(${hue} 80% 62%)" stroke="#27252d" stroke-width="2.5" stroke-linejoin="round"/></svg>`)}`;
}

const grant = (rkey: string) => ({
	uri: `at://${did}/app.booksky.sticker.grant/${rkey}`,
	cid:
		records.find(([key]) => key === rkey)?.[1] ??
		`bafyrei${rkey.replace(/[^a-z]/g, '').padEnd(52, 'a')}`
});

/** Where the real pictures come from, for a preconnect. Empty when stand-ins are used. */
export const bookOrigins = offline ? [] : ['https://cdn.bsky.app'];

export const bookStickers: StickerBookItem[] = records.map(
	([rkey, , blob, name, alt, material], index) => ({
		grant: grant(rkey),
		...(offline
			? { src: standIn(index) }
			: {
					src: `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${blob}@webp`,
					fallbackSrc: `${pds}/xrpc/com.atproto.sync.getBlob?did=${did}&cid=${blob}`
				}),
		alt,
		name,
		material
	})
);

// Drawn Booksky designs, finished live on open pages: an app passes the look it read from the
// design record with the preview and the clean image, CDN first. Here both are inline drawings.
const booksky = (name: string, rkey: string): StickerBookItem => {
	const design = bookskyDesigns.find((entry) => entry.name === name)!;
	const look = readBookskyLook(design.record).look!;
	return {
		grant: grant(rkey),
		src: design.preview,
		alt: name,
		name,
		booksky: { look, preview: [design.preview], image: [design.image] }
	};
};
bookStickers.push(
	booksky('Foil star', 'booksky-foil-star'),
	booksky('Sequin star', 'booksky-sequin-star'),
	booksky('Holo cloud', 'booksky-holo-cloud')
);

const at = (
	rkey: string,
	x: number,
	y: number,
	rotation = 0,
	scale?: number,
	more: { z?: number; peeling?: boolean } = {}
) => ({
	grant: grant(rkey),
	x,
	y,
	...(rotation ? { rotation } : {}),
	...(scale ? { scale } : {}),
	...more
});

/** A filled book. One placement points at a grant the host could not resolve. */
export const bookValue: StickerBookValue = {
	pages: [
		{
			title: 'Space cadets',
			placements: [
				at('space-cadet-sleep-orbit', 2700, 2900, -80, 160),
				at('star-catcher', 7100, 3400, 60, 160),
				at('space-cadet-comet-ride', 3000, 6500, 40, 150, { z: 1 }),
				at('space-cadet-hello-earth', 7200, 7300, -110, 140, { peeling: true }),
				// Not among the stickers: kept in the record, never drawn.
				{
					grant: { uri: `at://${did}/app.booksky.sticker.grant/pending`, cid: 'bafyreipending' },
					x: 5000,
					y: 5000,
					rotation: 120,
					note: 'unknown fields survive edits'
				} as never
			]
		},
		{
			title: 'Tiny triumphs',
			placements: [
				at('tiny-triumphs-yay', 3000, 3100, -60, 160),
				at('tiny-triumphs-proud-of-you', 7200, 3600, 90, 150),
				at('tiny-triumphs-thank-you', 4900, 7000, -40, 160, { z: 3 })
			]
		},
		{
			title: 'Finds',
			placements: [
				at('vinyl-finds', 3200, 3300, 70, 170),
				at('take-my-heart', 6800, 6600, -90, 160)
			]
		},
		{
			title: 'Booksky',
			placements: [
				at('zero-gravity', 5000, 4300, -40, 180),
				at('booksky-foil-star', 2600, 7600, 80, 120),
				at('booksky-sequin-star', 7400, 7700, -60, 120),
				at('booksky-holo-cloud', 2300, 2600, 30, 110)
			]
		}
	],
	favorites: [grant('star-catcher'), grant('tiny-triumphs-yay'), grant('vinyl-finds')]
};
