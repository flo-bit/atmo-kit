// Prototype state for the page editor variants. It works on `page.atmo.page` nodes as they are
// stored, so what the variants do maps to the format. Nothing is saved.
import {
	Clock,
	Hourglass,
	Image,
	LayoutGrid,
	Link,
	List,
	MapPin,
	Play,
	Puzzle,
	Rss,
	StickyNote,
	Type,
	UserRound,
	type IconNode
} from '@sketchyicons/svelte';
import { isAccentColor, isBaseColor, type AccentColor, type BaseColor } from '#lib';
import newSite from './fixtures/new.json';
import linksSite from './fixtures/links.json';
import sectionsSite from './fixtures/sections.json';
import multipageSite from './fixtures/multipage.json';
import coast from '../../../../playground/assets/coast.webp';
import forest from '../../../../playground/assets/forest.webp';
import mika from '../../../../playground/assets/mika.webp';

const blobs = import.meta.glob<string>('./fixtures/blobs/*.png', {
	eager: true,
	query: '?url',
	import: 'default'
});
const blobUrl = (cid?: string) =>
	Object.entries(blobs).find(([path]) => cid && path.includes(cid))?.[1];

export type Content = {
	$type: string;
	uri?: string;
	title?: string;
	description?: string;
	text?: string;
	format?: string;
	name?: string;
	alt?: string;
	timezone?: string;
	target?: string;
	image?: { ref?: { $link?: string } };
	[key: string]: unknown;
};
export type Cell = { x: number; y: number; width: number; height: number };
export type Breakpoint = 'default' | 'wide';
export type PageNode = {
	id: string;
	kind: string;
	preset?: string;
	label?: string;
	content?: Content;
	layout?: {
		$type: string;
		default?: { columns?: number };
		wide?: { columns?: number };
		rows?: string;
		direction?: string;
	};
	placement?: { $type: string; default?: Partial<Cell>; wide?: Partial<Cell> };
	presentation?: { $type: string; position?: string; platform?: string };
	style?: { width?: string; surface?: string; textSize?: string };
	fallback?: { title?: string; uri?: string; description?: string };
	inputs?: { name: string; source: Record<string, unknown> }[];
	generatedChildren?: { input: string; binding: Record<string, unknown>; maxItems?: number };
	children?: PageNode[];
};
export type Page = {
	uri: string;
	path: string;
	title?: string;
	preset?: string;
	sections: PageNode[];
};
type Bundle = { did: string; handle: string; records: { uri: string; value: unknown }[] };

export type NodeKind =
	| 'profile'
	| 'grid'
	| 'links'
	| 'list'
	| 'text'
	| 'link'
	| 'image'
	| 'map'
	| 'video'
	| 'clock'
	| 'countdown'
	| 'post'
	| 'unknown';

export function kindOf(node: PageNode): NodeKind {
	if (node.generatedChildren) return 'list';
	const layout = node.layout?.$type;
	if (layout === 'page.atmo.layout#grid') return 'grid';
	if (layout === 'page.atmo.layout#flow') return 'links';
	switch (node.content?.$type) {
		case 'page.atmo.content#profile':
			return 'profile';
		case 'page.atmo.content#text':
			return 'text';
		case 'page.atmo.content#link':
			return 'link';
		case 'page.atmo.content#image':
			return 'image';
		case 'page.atmo.content#location':
			return 'map';
		case 'page.atmo.content#embed':
			return 'video';
		case 'page.atmo.card#clock':
			return 'clock';
		case 'page.atmo.card#countdown':
			return 'countdown';
		case 'page.atmo.content#recordRef':
			return 'post';
	}
	return 'unknown';
}

/** What an app allows on its pages. The editor shows these and keeps everything else as it is. */
export type CardType = {
	id: NodeKind;
	label: string;
	icon: IconNode;
	/** Columns and rows in an eight-column grid. */
	size: [number, number];
	make: () => Content;
};
export const defaultCardTypes: CardType[] = [
	{
		id: 'link',
		label: 'Link',
		icon: Link,
		size: [2, 2],
		make: () => ({ $type: 'page.atmo.content#link', uri: '', title: '' })
	},
	{
		id: 'text',
		label: 'Note',
		icon: StickyNote,
		size: [4, 2],
		make: () => ({ $type: 'page.atmo.content#text', text: '', format: 'markdown' })
	},
	{
		id: 'image',
		label: 'Image',
		icon: Image,
		size: [2, 2],
		make: () => ({ $type: 'page.atmo.content#image', alt: '' })
	},
	{
		id: 'map',
		label: 'Map',
		icon: MapPin,
		size: [2, 2],
		make: () => ({
			$type: 'page.atmo.content#location',
			latitude: '35.0116',
			longitude: '135.7681',
			name: 'Kyoto',
			zoom: 11
		})
	},
	{
		id: 'video',
		label: 'Video',
		icon: Play,
		size: [4, 2],
		make: () => ({ $type: 'page.atmo.content#embed', uri: '', provider: 'youtube', title: '' })
	},
	{
		id: 'clock',
		label: 'Clock',
		icon: Clock,
		size: [2, 1],
		make: () => ({ $type: 'page.atmo.card#clock', timezone: 'Asia/Tokyo' })
	},
	{
		id: 'countdown',
		label: 'Countdown',
		icon: Hourglass,
		size: [2, 1],
		make: () => ({ $type: 'page.atmo.card#countdown', target: '2027-03-20T09:00:00.000Z' })
	}
];
export type SectionKind = 'grid' | 'links' | 'text' | 'list';
export const sectionTypes: { id: SectionKind; label: string; icon: IconNode }[] = [
	{ id: 'grid', label: 'Card grid', icon: LayoutGrid },
	{ id: 'links', label: 'Links', icon: List },
	{ id: 'text', label: 'Text', icon: Type },
	{ id: 'list', label: 'Posts', icon: Rss }
];
export const iconOf = (node: PageNode): IconNode =>
	[...defaultCardTypes, ...sectionTypes].find((type) => type.id === kindOf(node))?.icon ??
	{ profile: UserRound, post: Rss }[kindOf(node) as string] ??
	Puzzle;

export type ListSource = 'posts' | 'blog' | 'events';
export function listSource(node: PageNode): ListSource {
	const binding = String(node.generatedChildren?.binding.$type);
	if (binding.endsWith('#documents')) return 'blog';
	const source = node.inputs?.[0]?.source ?? {};
	return String(source.collection).includes('calendar.event') ? 'events' : 'posts';
}

export const host = (uri = '') => {
	if (uri.startsWith('mailto:')) return uri.slice(7);
	if (uri.startsWith('at://')) return 'Page';
	if (uri.startsWith('data:')) return 'Contact';
	return uri
		.replace(/^[a-z]+:\/\//, '')
		.replace(/^www\./, '')
		.split(/[/?#]/)[0];
};
export const looksLikeLink = (text: string) =>
	/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text);

/** A short name for a node, for outlines and menus. */
export function titleOf(node: PageNode): string {
	const content = node.content;
	const kind = kindOf(node);
	if (kind === 'profile') return 'Profile';
	if (kind === 'text')
		return (
			content?.text
				?.split('\n')[0]
				.replace(/[#*_>`]/g, '')
				.trim() || 'Text'
		);
	if (kind === 'grid') return node.label || 'Cards';
	if (kind === 'links') return node.label || 'Links';
	if (kind === 'list')
		return node.label || { posts: 'Posts', blog: 'Blog posts', events: 'Events' }[listSource(node)];
	return (
		content?.title ||
		content?.name ||
		node.label ||
		node.fallback?.title ||
		(kind === 'link' && host(content?.uri)) ||
		defaultCardTypes.find((type) => type.id === kind)?.label ||
		'Card from another app'
	);
}

// The grid: cells never overlap, and they float up, as on the published page.
const hit = (a: Cell, b: Cell) =>
	a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
export const columns = (section: PageNode, bp: Breakpoint) =>
	section.layout?.[bp]?.columns ?? (bp === 'wide' ? 8 : 4);
export function cellOf(node: PageNode, bp: Breakpoint): Cell {
	const cell = node.placement?.[bp];
	return { x: cell?.x ?? 0, y: cell?.y ?? 0, width: cell?.width ?? 1, height: cell?.height ?? 1 };
}
export function setCell(node: PageNode, bp: Breakpoint, cell: Cell) {
	node.placement ??= { $type: 'page.atmo.placement#gridCell' };
	node.placement[bp] = { ...cell };
}
export function freeSlot(cells: Cell[], cols: number, width: number, height: number) {
	for (let y = 0; ; y++)
		for (let x = 0; x <= cols - width; x++)
			if (!cells.some((cell) => hit(cell, { x, y, width, height }))) return { x, y };
}
/** Resolve overlaps after `moved` changed; it keeps its place and the others make room. */
export function arrange(section: PageNode, bp: Breakpoint, moved?: string) {
	const cols = columns(section, bp);
	const items = (section.children ?? []).map((node) => ({ node, cell: cellOf(node, bp) }));
	for (const { cell } of items) {
		cell.width = Math.max(1, Math.min(cell.width, cols));
		cell.height = Math.max(1, cell.height);
		cell.x = Math.max(0, Math.min(cell.x, cols - cell.width));
		cell.y = Math.max(0, cell.y);
	}
	const byPlace = (a: (typeof items)[number], b: (typeof items)[number]) =>
		a.cell.y - b.cell.y || a.cell.x - b.cell.x;
	items.sort((a, b) => Number(b.node.id === moved) - Number(a.node.id === moved) || byPlace(a, b));
	const placed: typeof items = [];
	for (const item of items) {
		for (let again = true; again;) {
			again = false;
			for (const other of placed)
				if (hit(item.cell, other.cell)) {
					item.cell.y = other.cell.y + other.cell.height;
					again = true;
				}
		}
		placed.push(item);
	}
	for (const item of placed.sort(byPlace))
		while (
			item.cell.y > 0 &&
			!placed.some(
				(other) => other !== item && hit({ ...item.cell, y: item.cell.y - 1 }, other.cell)
			)
		)
			item.cell.y--;
	for (const { node, cell } of items) setCell(node, bp, cell);
}
/** Lay the cards out in their order, each in the first free place. */
export function pack(section: PageNode) {
	for (const bp of ['default', 'wide'] as const) {
		const cols = columns(section, bp);
		const cells: Cell[] = [];
		for (const node of section.children ?? []) {
			const { width, height } = cellOf(node, bp);
			const w = Math.min(width, cols);
			const cell = { ...freeSlot(cells, cols, w, height), width: w, height };
			cells.push(cell);
			setCell(node, bp, cell);
		}
	}
}
/** Give every card of a grid a cell at both sizes. */
function normalize(section: PageNode) {
	for (const bp of ['default', 'wide'] as const) {
		const cols = columns(section, bp);
		const cells: Cell[] = [];
		const kids = section.children ?? [];
		for (const node of kids)
			if (node.placement?.[bp]?.x !== undefined) cells.push(cellOf(node, bp));
		for (const node of kids) {
			if (node.placement?.[bp]?.x !== undefined) continue;
			const small = /#(button|icon)$/.test(node.presentation?.$type ?? '');
			const width = Math.min(node.placement?.[bp]?.width ?? (cols >= 4 ? 2 : 1), cols);
			const height = node.placement?.[bp]?.height ?? (cols >= 4 && !small ? 2 : 1);
			const cell = { ...freeSlot(cells, cols, width, height), width, height };
			cells.push(cell);
			setCell(node, bp, cell);
		}
		arrange(section, bp);
	}
}

/** How wide a section is on the page. */
export const widthOf = (node: PageNode) =>
	node.style?.width === 'narrow' || kindOf(node) === 'profile' ? 'max-w-xl' : 'max-w-5xl';

export const sizes = [
	{ label: 'Small', width: 2, height: 2 },
	{ label: 'Wide', width: 4, height: 2 },
	{ label: 'Tall', width: 2, height: 4 },
	{ label: 'Large', width: 4, height: 4 }
];
export const kindLabel = (node: PageNode) =>
	[...defaultCardTypes, ...sectionTypes].find((type) => type.id === kindOf(node))?.label ?? 'Card';

export const looks = ['classic', 'minimal', 'playful', 'mono'] as const;
export type Look = (typeof looks)[number];
export type Theme = {
	look: Look;
	accent: AccentColor;
	base: BaseColor;
	scheme: 'auto' | 'light' | 'dark';
};

export const sites = {
	new: newSite,
	links: linksSite,
	sections: sectionsSite,
	multipage: multipageSite
};
export type SiteName = keyof typeof sites;
export const siteOf = (url: { searchParams: { get(name: string): string | null } }): SiteName => {
	const name = url.searchParams.get('site') ?? 'new';
	return name in sites ? (name as SiteName) : 'new';
};

let counter = 0;
const uid = () => `n${Date.now().toString(36)}${counter++}`;
const demoImages = [coast, forest];
/** A stand-in for a picture someone picked. */
export const demoImage = () => demoImages[counter++ % demoImages.length];

export class PageEditor {
	cardTypes: CardType[];
	/** Cards follow their order instead of being placed freely (the outline variant). */
	flow = false;
	/** Selected cards get a button for their settings (where settings are a popover or sheet). */
	settingsButton = true;
	/** On a phone a tap selects, and settings open from the card's button, so it can be moved. */
	phone = $state(false);
	did: string;
	handle: string;
	profile = $state({ name: '', description: '', avatar: '' });
	pages = $state<Page[]>([]);
	current = $state(0);
	theme = $state<Theme>({ look: 'classic', accent: 'pink', base: 'zinc', scheme: 'auto' });
	/** The node whose settings are open. */
	selected = $state<string | null>(null);
	/** Whether the selected node's settings are shown, where they are a popover or a sheet. */
	settingsOpen = $state(false);
	/** Which placement the grids show right now. */
	bp = $state<Breakpoint>('wide');
	/** Pictures picked in this session, by node. */
	uploads = $state<Record<string, string>>({});
	undo = $state<{ label: string; action?: string; run?: () => void } | null>(null);
	published = $state(false);
	documents: { title: string; description?: string; date: string }[];
	post: string;
	#undoTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(site: SiteName, cardTypes = defaultCardTypes) {
		this.cardTypes = cardTypes;
		const bundle = structuredClone(sites[site]) as unknown as Bundle;
		this.did = bundle.did;
		this.handle = bundle.handle;
		const value = (collection: string) =>
			bundle.records
				.filter((record) => record.uri.includes(`/${collection}/`))
				.map((record) => record.value as Record<string, unknown>);
		const siteRecord = value('page.atmo.site')[0] as {
			home: string;
			name?: string;
			description?: string;
			icon?: { image?: { ref?: { $link?: string } } };
			theme?: {
				preset?: string;
				scheme?: string;
				accent?: { name?: string };
				base?: { name?: string };
			};
		};
		const account = value('app.bsky.actor.profile')[0] as
			{ displayName?: string; description?: string } | undefined;
		this.profile = {
			name: siteRecord.name ?? account?.displayName ?? bundle.handle,
			description: siteRecord.description ?? account?.description ?? '',
			avatar: blobUrl(siteRecord.icon?.image?.ref?.$link) ?? (site === 'new' ? mika : '')
		};
		const pages = bundle.records
			.filter((record) => record.uri.includes('/page.atmo.page/'))
			.map((record) => ({ ...(record.value as Page), uri: record.uri }));
		pages.sort((a, b) => Number(b.uri === siteRecord.home) - Number(a.uri === siteRecord.home));
		for (const page of pages)
			for (const section of page.sections) if (kindOf(section) === 'grid') normalize(section);
		this.pages = pages;
		const theme = siteRecord.theme ?? {};
		const preset = (theme.preset ?? '').split('-')[0];
		this.theme = {
			look:
				({ soft: 'playful', studio: 'minimal' } as Record<string, Look>)[preset] ??
				looks.find((look) => look === preset) ??
				'classic',
			accent: isAccentColor(theme.accent?.name) ? theme.accent.name : 'pink',
			base: isBaseColor(theme.base?.name) ? theme.base.name : 'zinc',
			scheme: theme.scheme === 'light' || theme.scheme === 'dark' ? theme.scheme : 'auto'
		};
		const documents = value('site.standard.document').map((document) => ({
			title: String(document.title),
			description: document.description as string | undefined,
			date: String(document.publishedAt)
		}));
		this.documents = documents.length
			? documents
			: [
					{
						title: 'Glaze tests, round three',
						description: 'Ash, iron and a happy accident.',
						date: '2026-11-20'
					},
					{ title: 'A small kiln in a small flat', date: '2026-10-02' },
					{ title: 'What I pack for a market day', date: '2026-09-12' }
				];
		this.post =
			(value('app.bsky.feed.post')[0]?.text as string | undefined) ??
			'New batch of cups is out of the kiln. Photos tomorrow.';
	}

	/** Cards follow their order from here on, as the outline variant shows them. */
	useFlow() {
		this.flow = true;
		this.settingsButton = false;
		const order = (node: PageNode) => cellOf(node, 'wide').y * 100 + cellOf(node, 'wide').x;
		for (const page of this.pages)
			for (const section of page.sections)
				if (kindOf(section) === 'grid') {
					section.children?.sort((a, b) => order(a) - order(b));
					pack(section);
				}
	}
	get page() {
		return this.pages[this.current];
	}
	get sections() {
		return this.page.sections;
	}
	/** Pages that can be opened from the navigation: not the ones that show one record. */
	get openPages() {
		return this.pages.filter((page) => !page.path.includes(':'));
	}
	pageTitle = (page: Page) => page.title ?? (page.path === '/' ? 'Home' : page.path.slice(1));
	open(page: Page) {
		this.current = this.pages.indexOf(page);
		this.select(null);
	}
	get cardCount() {
		return this.sections.reduce((sum, section) => sum + (section.children?.length ?? 0), 0);
	}

	find(
		id: string,
		list: PageNode[] = this.sections,
		parent?: PageNode
	): { node: PageNode; list: PageNode[]; index: number; parent?: PageNode } | undefined {
		for (const [index, node] of list.entries()) {
			if (node.id === id) return { node, list, index, parent };
			const inside = node.children && this.find(id, node.children, node);
			if (inside) return inside;
		}
	}
	/** Select a node. Text is edited in place, so its settings wait until they are asked for. */
	select(id: string | null, settings?: boolean) {
		const node = id ? this.find(id)?.node : undefined;
		this.selected = node ? id : null;
		this.settingsOpen = !!node && (settings ?? (!this.phone && kindOf(node) !== 'text'));
	}
	get selectedNode() {
		return this.selected ? this.find(this.selected)?.node : undefined;
	}
	#isCards = (node?: PageNode) => !!node && ['grid', 'links'].includes(kindOf(node));
	/** Where a new card goes: the section being worked in, else the last one that holds cards. */
	cardSection(): PageNode {
		const where = this.selected ? this.find(this.selected) : undefined;
		if (this.#isCards(where?.parent)) return where!.parent!;
		if (!where?.parent && this.#isCards(where?.node)) return where!.node;
		return this.sections.findLast(this.#isCards) ?? this.addSection('grid');
	}

	addCard(type: NodeKind, init: Partial<Content> = {}, into = this.cardSection()) {
		const cardType = this.cardTypes.find((entry) => entry.id === type);
		if (!cardType) return;
		const id = uid();
		(into.children ??= []).push({ id, kind: 'leaf', content: { ...cardType.make(), ...init } });
		// The stored node, so that what is set on it shows.
		const node = into.children.at(-1)!;
		if (type === 'image') this.uploads[id] = demoImages[counter % demoImages.length];
		if (kindOf(into) === 'grid') {
			for (const bp of ['default', 'wide'] as const) {
				const cols = columns(into, bp);
				const width = Math.min(cardType.size[0], cols);
				const cells = into.children.slice(0, -1).map((child) => cellOf(child, bp));
				setCell(node, bp, {
					...freeSlot(cells, cols, width, cardType.size[1]),
					width,
					height: cardType.size[1]
				});
			}
		}
		this.select(node.id);
		return this.find(node.id)!.node;
	}
	addLink(uri: string, into?: PageNode) {
		const name = host(uri).split('.').at(-2) ?? '';
		return this.addCard(
			'link',
			{ uri, title: name && name[0].toUpperCase() + name.slice(1) },
			into
		);
	}
	addSection(kind: SectionKind, at = this.sections.length, text = ''): PageNode {
		const id = uid();
		// A cards section nothing was put into makes way.
		const last = this.sections.at(-1);
		if (
			at === this.sections.length &&
			this.#isCards(last) &&
			!last?.children?.length &&
			!last?.label
		) {
			this.sections.pop();
			at--;
		}
		const narrow = { style: { width: 'narrow' } };
		const node: PageNode = {
			grid: {
				id,
				kind: 'container',
				preset: 'grid',
				layout: {
					$type: 'page.atmo.layout#grid',
					default: { columns: 4 },
					wide: { columns: 8 },
					rows: 'square'
				},
				children: []
			},
			links: {
				id,
				kind: 'container',
				preset: 'links',
				layout: { $type: 'page.atmo.layout#flow' },
				...narrow,
				children: []
			},
			text: {
				id,
				kind: 'leaf',
				preset: 'text',
				content: { $type: 'page.atmo.content#text', text, format: 'markdown' },
				...narrow
			},
			list: {
				id,
				kind: 'container',
				preset: 'list',
				label: 'Latest posts',
				layout: { $type: 'page.atmo.layout#flow' },
				...narrow
			}
		}[kind];
		this.sections.splice(at, 0, node);
		const added = this.sections[at];
		if (kind === 'list') this.setSource(added, 'posts');
		this.select(kind === 'text' ? null : id, kind === 'list');
		return added;
	}
	setSource(node: PageNode, source: ListSource) {
		const maxItems = node.generatedChildren?.maxItems ?? 3;
		if (source === 'posts') {
			node.inputs = [
				{
					name: 'main',
					source: {
						$type: 'page.atmo.source#query',
						target: { $type: 'page.atmo.source#endpoint', uri: 'https://public.api.bsky.app' },
						method: 'app.bsky.feed.getAuthorFeed',
						params: { actor: this.did, filter: 'posts_no_replies' }
					}
				}
			];
			node.generatedChildren = {
				input: 'main',
				binding: { $type: 'page.atmo.binding#items', path: 'feed', view: 'post' },
				maxItems
			};
		} else {
			const collection =
				source === 'blog' ? 'site.standard.document' : 'community.lexicon.calendar.event';
			node.inputs = [
				{ name: 'main', source: { $type: 'page.atmo.source#repoRecords', collection } }
			];
			node.generatedChildren = {
				input: 'main',
				binding:
					source === 'blog'
						? { $type: 'page.atmo.binding#documents' }
						: { $type: 'page.atmo.binding#records', view: 'upcoming' },
				maxItems
			};
		}
		node.label = { posts: 'Latest posts', blog: 'Blog', events: 'Upcoming events' }[source];
	}
	/** A grid and a column of links hold the same cards; only the layout differs. */
	setLayout(section: PageNode, layout: 'grid' | 'links') {
		if (layout === 'grid') {
			section.layout = {
				$type: 'page.atmo.layout#grid',
				default: { columns: 4 },
				wide: { columns: 8 },
				rows: 'square'
			};
			section.style = { ...section.style, width: undefined };
			normalize(section);
		} else {
			const order = (node: PageNode) => cellOf(node, 'wide').y * 100 + cellOf(node, 'wide').x;
			section.children?.sort((a, b) => order(a) - order(b));
			section.layout = { $type: 'page.atmo.layout#flow' };
			section.style = { ...section.style, width: 'narrow' };
		}
		section.preset = layout;
	}
	resize(node: PageNode, width: number, height: number) {
		const section = this.find(node.id)?.parent;
		if (!section) return;
		setCell(node, this.bp, { ...cellOf(node, this.bp), width, height });
		if (this.flow) pack(section);
		else arrange(section, this.bp, node.id);
	}
	remove(id: string) {
		const where = this.find(id);
		if (!where) return;
		const { list, index, parent } = where;
		const [node] = list.splice(index, 1);
		const cells = parent?.children?.map(
			(child) => [child, $state.snapshot(child.placement)] as const
		);
		if (parent && kindOf(parent) === 'grid') {
			if (this.flow) pack(parent);
			else for (const bp of ['default', 'wide'] as const) arrange(parent, bp);
		}
		if (this.selected === id) this.select(null);
		this.#offerUndo(`${where.parent ? 'Card' : 'Section'} deleted`, () => {
			list.splice(index, 0, node);
			for (const [child, placement] of cells ?? []) child.placement = placement;
		});
	}
	#offerUndo(label: string, run: () => void) {
		clearTimeout(this.#undoTimer);
		this.undo = {
			label,
			run: () => {
				run();
				this.undo = null;
			}
		};
		this.#undoTimer = setTimeout(() => (this.undo = null), 6000);
	}
	move(list: PageNode[], from: number, to: number, parent?: PageNode) {
		if (to < 0 || to >= list.length || from === to) return;
		list.splice(to, 0, ...list.splice(from, 1));
		if (parent && kindOf(parent) === 'grid') pack(parent);
	}
	addPage(title = 'New page') {
		const path = `/${title.toLowerCase().replace(/\W+/g, '-')}`;
		this.pages.push({
			uri: `at://${this.did}/page.atmo.page/${uid()}`,
			path: this.pages.some((page) => page.path === path) ? `${path}-${this.pages.length}` : path,
			title,
			preset: 'sections',
			sections: []
		});
		this.current = this.pages.length - 1;
		this.addSection('text', 0, `# ${title}`);
		return this.page;
	}
	imageOf(node: PageNode) {
		return this.uploads[node.id] ?? blobUrl(node.content?.image?.ref?.$link);
	}
}

/** Reorder rows by dragging a handle inside one. Rows are the `[data-row]` children of a list. */
export function dragReorder(
	event: PointerEvent,
	from: number,
	move: (from: number, to: number) => void
) {
	const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-row]');
	const list = row?.parentElement;
	if (!row || !list) return;
	event.preventDefault();
	let index = from;
	let lastY = event.clientY;
	const onMove = (moveEvent: PointerEvent) => {
		const down = moveEvent.clientY > lastY;
		lastY = moveEvent.clientY;
		const rows = [...list.querySelectorAll<HTMLElement>(':scope > [data-row]')];
		const to = rows.filter((other, i) => {
			if (i === index) return false;
			const box = other.getBoundingClientRect();
			return moveEvent.clientY > box.top + box.height / 2;
		}).length;
		if (to === index || to > index !== down) return;
		move(index, to);
		index = to;
	};
	const stop = () => {
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', stop);
		window.removeEventListener('pointercancel', stop);
	};
	window.addEventListener('pointermove', onMove);
	window.addEventListener('pointerup', stop);
	window.addEventListener('pointercancel', stop);
}
