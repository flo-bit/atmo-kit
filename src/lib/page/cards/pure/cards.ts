/**
 * The core pack's pure card halves (spec §3, step 8a): one `PureCardType` per card kind of Blento's
 * page.atmo editor (`kinds.ts`), with matching and reading from Blento's `item.ts` (`readCard`).
 *
 * - `match(node)`: the node reads as this kind. A few readings depend on the save's pending tasks
 *   (a picture from a post until it is uploaded); `matchCoreCard(node, { did, tasks })` sees them.
 * - `read(node)`: its settings, as Blento's card components and settings panels edit them.
 * - `write(settings, ctx)`: the node fields these settings decide (`NodePatch`), with the save's
 *   tasks; `{ error }` when they cannot be stored yet. The core applies the difference between
 *   `write(read(node))` and `write(next)` (`applyCardEdit`), so unknown fields survive.
 * - `create`: blank settings, and settings from a pasted URL (`fromUrl`).
 *
 * Settings stay Blento's legacy card vocabulary (`cardData`): the v3 UI shows `fields` for the
 * common types and can reuse Blento's settings components for the rest.
 *
 * Decision (E3): `level: 'look'` kinds without a write (lists, groups, documents, feeds) and the
 * fallback are still types, so a registry can say how far a node is editable. Unknown nodes match
 * nothing and are `cell`-level in the registry.
 */
import { fallback as fallbackOf } from '../../format/builders.js';
import type {
	AnyPureCardType,
	CardCsp,
	CellSize,
	NodePatch,
	PureCardType,
	SettingsField,
	WriteContext
} from '../../types/card.js';
import type { PageNode, PageTask } from '../../types/records.js';
import { CARD_KINDS, type CardKind, type Parts } from './kinds.js';
import { readCard, type ReadContext } from './read.js';
import { URL_HANDLERS } from './urls.js';
import { META } from './meta.js';

type Data = Record<string, unknown>;
type AnyNode = Data & { id: string; children?: AnyNode[] };

/** The settings of a core card: Blento's `cardData`, keyed as its card components key it. */
export type CardSettings = Record<string, unknown>;

/** A pure card type of the core pack, with the legacy card type its settings belong to. */
export interface CoreCardType extends PureCardType<CardSettings> {
	/** The legacy card type (Blento's card component) whose settings `read`/`write` use. */
	cardType: string;
	/** Where the caption goes: the node's `label` (default), or `content.title` (Germ). */
	caption?: 'label' | 'title';
	/** The card's own surface when new: `base`, `transparent` (Blento's `defaultColor`). */
	defaultColor?: string;
	/** Shown as the page shows it, with settings or without (lists, documents, SVG images). */
	drawnAsPage?: (node: PageNode, settings: CardSettings) => boolean;
	/** The settings with which `write` can always run (for nodes read with none). */
	read(node: PageNode, ctx?: ReadContext): CardSettings;
}

type Meta = (typeof META)[string];

/** Players the embed kinds frame: their view's `csp.frame` (Blento's `FRAME_HOSTS`). */
const FRAMES: Record<string, string[]> = {
	youtubeVideo: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
	'spotify-list-embed': ['https://open.spotify.com'],
	'apple-music-embed': ['https://embed.music.apple.com'],
	'bandcamp-embed': ['https://bandcamp.com'],
	'soundcloud-embed': ['https://w.soundcloud.com'],
	'plyr-fm': ['https://plyr.fm'],
	'plyr-fm-collection': ['https://plyr.fm'],
	livestreamEmbed: ['https://stream.place']
};

/** The grid sizes of a card type from Blento's definition (narrow = `mobile*`). */
function sizeOf(meta: Meta | undefined): PureCardType['size'] {
	if (!meta?.size) return undefined;
	const cell = (width: number, height: number): CellSize => ({ width, height });
	const min = meta.minW || meta.minH ? cell(meta.minW ?? 1, meta.minH ?? 1) : undefined;
	const max = meta.maxW || meta.maxH ? cell(meta.maxW ?? 8, meta.maxH ?? 1000) : undefined;
	return {
		default: cell(meta.size.mobileW, meta.size.mobileH),
		wide: {
			default: cell(meta.size.w, meta.size.h),
			...(min ? { min } : {}),
			...(max ? { max } : {})
		},
		...(meta.canResize === false ? { resizable: false } : {})
	};
}

/** The parts of `kind` for `settings`, with the tasks they file. */
export function partsOf(
	kind: CardKind,
	settings: CardSettings,
	ctx: WriteContext
): { parts: Parts | string; tasks: PageTask[] } {
	const tasks: PageTask[] = [];
	if (!kind.parts) return { parts: {}, tasks };
	const plain = JSON.parse(JSON.stringify(settings ?? {})) as Data;
	const parts = kind.parts(plain, { did: ctx.did, page: ctx.page, node: ctx.node, todo: tasks });
	return { parts, tasks };
}

/** The settings fields of the common kinds; the rest use their own settings UI (E5). */
const FIELDS: Record<string, SettingsField<CardSettings>[]> = {
	text: [{ key: 'text', kind: 'text', label: 'Text', multiline: true }],
	section: [{ key: 'text', kind: 'text', label: 'Heading' }],
	link: [
		{ key: 'href', kind: 'url', label: 'Link' },
		{ key: 'title', kind: 'text', label: 'Title' },
		{ key: 'description', kind: 'text', label: 'Description', multiline: true },
		{ key: 'image', kind: 'image', label: 'Image' },
		{ key: 'showBackgroundImage', kind: 'toggle', label: 'Show image' }
	],
	button: [
		{ key: 'text', kind: 'text', label: 'Text' },
		{ key: 'href', kind: 'url', label: 'Link' }
	],
	image: [
		{ key: 'image', kind: 'image', label: 'Image' },
		{ key: 'alt', kind: 'text', label: 'Description' },
		{ key: 'href', kind: 'url', label: 'Link' }
	],
	bigsocial: [{ key: 'href', kind: 'url', label: 'Link' }],
	mapLocation: [
		{ key: 'name', kind: 'text', label: 'Place' },
		{ key: 'zoom', kind: 'number', label: 'Zoom', min: 0, max: 22, step: 1 },
		{ key: 'linkToGoogleMaps', kind: 'toggle', label: 'Open in maps' }
	],
	clock: [{ key: 'timezone', kind: 'text', label: 'Time zone' }],
	countdown: [{ key: 'targetDate', kind: 'text', label: 'Date' }],
	rssFeed: [
		{ key: 'href', kind: 'url', label: 'Feed' },
		{ key: 'itemCount', kind: 'number', label: 'Items', min: 1, max: 50, step: 1 },
		{ key: 'showDescription', kind: 'toggle', label: 'Show descriptions' }
	],
	githubProfile: [{ key: 'user', kind: 'text', label: 'GitHub user' }],
	listenbrainzNowPlaying: [{ key: 'username', kind: 'text', label: 'ListenBrainz user' }],
	listenbrainzRecentListens: [{ key: 'username', kind: 'text', label: 'ListenBrainz user' }],
	blueskyFeed: [{ key: 'handle', kind: 'handle', label: 'Account' }]
};

/** A card kind as a `CoreCardType`. */
function cardTypeOf(kind: CardKind): CoreCardType {
	const meta = META[kind.cardType];
	const urlHandler = kind.kind === kind.cardType ? URL_HANDLERS[kind.cardType] : undefined;
	const creatable = !!kind.parts && kind.kind === kind.cardType;
	const level = kind.level;
	const type: CoreCardType = {
		type: kind.kind,
		cardType: kind.cardType,
		level,
		...(kind.caption ? { caption: kind.caption } : {}),
		...(meta?.defaultColor ? { defaultColor: meta.defaultColor } : {}),
		match: (node) => readCard(node as AnyNode, { did: '' })?.kind === kind.kind,
		read(node, ctx) {
			const reading = readCard(node as AnyNode, ctx ?? { did: '' });
			const settings: Data = {
				...(reading?.settings ?? {}),
				...(kind.read?.(node as AnyNode) ?? {})
			};
			for (const key of Object.keys(settings))
				if (settings[key] === undefined) delete settings[key];
			// The card's own ladder gives a latest-post card without a caption a default one; a
			// stored node without a label has none.
			if (reading?.cardType === 'latestPost' && settings.label === undefined) settings.label = '';
			return settings;
		},
		write(settings, ctx) {
			if (!kind.parts) return { error: 'This card is edited where it is shown.' };
			const { parts, tasks } = partsOf(kind, settings, ctx);
			if (typeof parts === 'string') return { error: parts };
			return { ...(parts as NodePatch), ...(tasks.length ? { tasks } : {}) };
		},
		...(FIELDS[kind.kind] ? { fields: FIELDS[kind.kind] } : {}),
		...(kind.body
			? { drawnAsPage: (node, settings) => kind.body!(node as AnyNode, settings) }
			: {}),
		...(creatable
			? {
					create: {
						blank: () => structuredClone(meta?.blank ?? {}),
						...(urlHandler
							? {
									fromUrl: (url: URL) => {
										const from = urlHandler.from(url.href);
										return from ? { ...structuredClone(meta?.blank ?? {}), ...from } : null;
									},
									priority: urlHandler.priority
								}
							: {})
					}
				}
			: {}),
		...(sizeOf(meta) ? { size: sizeOf(meta) } : {}),
		...(FRAMES[kind.kind] ? { csp: { frame: FRAMES[kind.kind] } satisfies CardCsp } : {}),
		meta: {
			name: meta?.name ?? kind.panel?.name ?? kind.kind,
			icon: meta?.icon ?? '',
			...(meta?.groups?.[0] ? { group: meta.groups[0] } : {}),
			...(meta?.keywords ? { keywords: meta.keywords } : {})
		}
	};
	return type;
}

/** Every core card type, in Blento's order. Germ icons before social icons (both match links). */
export const coreCardTypes: readonly CoreCardType[] = [...CARD_KINDS.values()].map(cardTypeOf);

export const coreCardType = (type: string): CoreCardType | undefined =>
	coreCardTypes.find((entry) => entry.type === type);

/**
 * The core card type a node is, or undefined (it is `cell`-level: moved and removed only).
 * Reads once; faster than trying every type's `match`.
 */
export function matchCoreCard(node: PageNode, ctx?: ReadContext): CoreCardType | undefined {
	const kind = readCard(node as AnyNode, ctx ?? { did: '' })?.kind;
	return kind ? coreCardType(kind) : undefined;
}

/**
 * The type a new card of legacy card type `cardType` is created as (Blento's `kindForNew`): a Germ
 * link is a `germ` card.
 */
export function coreCardForNew(cardType: string, settings: CardSettings): CoreCardType | undefined {
	if (cardType === 'bigsocial' && settings.platform === 'germ') return coreCardType('germ');
	const type = coreCardType(cardType);
	return type?.cardType === cardType && type.create ? type : undefined;
}

/** The pure halves as a registry sees them. */
export const corePureCards: readonly AnyPureCardType[] = coreCardTypes;

/** A fallback for a node from its settings' caption and link, as the kinds build it. */
export const cardFallback = fallbackOf;
