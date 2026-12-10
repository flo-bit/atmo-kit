// State for the finished prototype: the shared page model plus what the final design adds.
// History, the current section, pages and their menu, the profile position and publishing.
import {
	PageEditor,
	arrange,
	cellOf,
	columns,
	demoImage,
	freeSlot,
	host,
	kindOf,
	setCell,
	titleOf,
	type Cell,
	type ListSource,
	type Page,
	type PageNode,
	type SectionKind,
	type SiteName,
	type Theme
} from '../shared/editor.svelte.js';
import { allElements, contentOf, sectionTypes, type ElementType } from './registry.js';

type Doc = {
	pages: Page[];
	open: string;
	home: string;
	menu: string[];
	theme: Theme;
	profile: { name: string; description: string; avatar: string };
	uploads: Record<string, string>;
};
export type PublishState = 'idle' | 'saving' | 'conflict' | 'error';
export type ProfilePosition = 'top' | 'side' | 'none';

const MORE_KEY = 'page-editor:several-sections';
export const slug = (title: string) =>
	`/${
		title
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || 'page'
	}`;
export const holdsCards = (node?: PageNode) => !!node && ['grid', 'links'].includes(kindOf(node));
export class Editor extends PageEditor {
	/** The page whose address is `/`. */
	home = $state('');
	/** The pages shown in the site's menu. */
	menu = $state<string[]>([]);
	/** The section elements are added to, when it still exists. */
	currentId = $state<string | null>(null);
	/** The device's choice to work with several sections. A page that has them shows them anyway. */
	severalPreferred = $state(false);
	/** Which arrangement is edited on a wide screen. */
	device = $state<'desktop' | 'phone'>('desktop');
	/** How much smaller the page is drawn (the desktop arrangement on a phone). */
	zoom = $state(1);
	/** A free place in a grid that was picked for the next element. */
	slot = $state<({ section: string } & Cell) | null>(null);

	publish = $state<PublishState>('idle');
	/** Edits set aside by Reload, to reapply on the version that was loaded. */
	draft = $state<string | null>(null);
	#saved = $state('');
	#now = $state('');
	#past = $state<string[]>([]);
	#future = $state<string[]>([]);
	#timer: ReturnType<typeof setTimeout> | undefined;
	#failNext: PublishState | null;
	#said = 0;
	/** Set while a pointer is down, so a drag is one step. */
	holding = false;

	/** The element types the host allows. The chooser, paste detection and settings follow it. */
	elements: ElementType[];
	/** What a list section can show. */
	listSources = sectionTypes.filter((type) => type.group === 'Lists');

	constructor(
		site: SiteName,
		failNext: PublishState | null = null,
		elements: ElementType[] = allElements
	) {
		super(site);
		this.elements = elements;
		for (const page of this.pages) for (const section of page.sections) this.#unlabel(section);
		this.home = this.pages[0].uri;
		this.menu = this.openPages.map((page) => page.uri);
		this.#failNext = failNext;
		// A site that has nothing on it was never published.
		this.#now = JSON.stringify(this.doc);
		this.#saved = site === 'new' ? '' : this.#now;
		try {
			this.severalPreferred = localStorage.getItem(MORE_KEY) === '1';
		} catch {
			// No storage: the choice lasts for this visit.
		}
	}

	/**
	 * Sections have no headings here. A heading stored on a section that holds elements becomes a
	 * Heading element at its top; on other sections it is not shown.
	 */
	#unlabel(section: PageNode) {
		const text = section.label;
		delete section.label;
		if (!text || !holdsCards(section)) return;
		const heading: PageNode = {
			id: `h-${section.id}`,
			kind: 'leaf',
			content: { $type: 'page.atmo.content#text', as: 'section', text, format: 'plain' },
			presentation: { $type: 'page.atmo.presentation#heading' },
			style: { surface: 'transparent' }
		};
		const children = (section.children ??= []);
		if (kindOf(section) === 'grid')
			for (const bp of ['default', 'wide'] as const) {
				for (const child of children) {
					const cell = cellOf(child, bp);
					setCell(child, bp, { ...cell, y: cell.y + 1 });
				}
				setCell(heading, bp, { x: 0, y: 0, width: columns(section, bp), height: 1 });
			}
		children.unshift(heading);
	}

	// The document and its history.
	get doc(): Doc {
		return {
			pages: this.pages,
			open: this.page.uri,
			home: this.home,
			menu: this.menu,
			theme: this.theme,
			profile: this.profile,
			uploads: this.uploads
		};
	}
	#apply(json: string) {
		const doc = JSON.parse(json) as Doc;
		this.pages = doc.pages;
		this.current = Math.max(
			0,
			doc.pages.findIndex((page) => page.uri === doc.open)
		);
		this.home = doc.home;
		this.menu = doc.menu;
		this.theme = doc.theme;
		this.profile = doc.profile;
		this.uploads = doc.uploads;
		this.#now = json;
		if (this.selected && !this.find(this.selected)) this.select(null);
		this.undo = null;
	}
	/** Call from an effect: notes each change as a step once it has settled. */
	observe() {
		const json = JSON.stringify(this.doc);
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#commit(json), 300);
	}
	#commit(json = JSON.stringify(this.doc)) {
		clearTimeout(this.#timer);
		if (this.holding) return void (this.#timer = setTimeout(() => this.#commit(), 150));
		// Opening another page is not a step.
		const same = (a: string, b: string) =>
			JSON.stringify({ ...JSON.parse(a), open: '' }) ===
			JSON.stringify({ ...JSON.parse(b), open: '' });
		if (json === this.#now) return;
		if (!same(json, this.#now)) {
			this.#past.push(this.#now);
			if (this.#past.length > 100) this.#past.shift();
			this.#future = [];
		}
		this.#now = json;
	}
	/** A pointer went down: what changed before it is its own step. */
	hold(down: boolean) {
		if (down) this.#commit();
		this.holding = down;
	}
	get canUndo() {
		return this.#past.length > 0 && this.publish !== 'saving';
	}
	get canRedo() {
		return this.#future.length > 0 && this.publish !== 'saving';
	}
	undoStep() {
		this.#commit();
		if (!this.canUndo) return;
		this.#future.push(this.#now);
		this.#apply(this.#past.pop()!);
	}
	redoStep() {
		this.#commit();
		if (!this.canRedo) return;
		this.#past.push(this.#now);
		this.#apply(this.#future.pop()!);
	}
	get dirty() {
		const rest = (doc: Doc) => JSON.stringify({ ...doc, open: '' });
		return !this.#saved || rest(this.doc) !== rest(JSON.parse(this.#saved) as Doc);
	}

	// Sections.
	get content() {
		return this.sections.filter((section) => kindOf(section) !== 'profile');
	}
	/** Section controls show once a page has several sections, or when the device asked for them. */
	get several() {
		return this.severalPreferred || this.content.length > 1;
	}
	setSeveral(on: boolean) {
		this.severalPreferred = on;
		try {
			localStorage.setItem(MORE_KEY, on ? '1' : '0');
		} catch {
			// See the constructor.
		}
	}
	/** The current section: the one last worked in, else the last that holds cards, else the last. */
	get section(): PageNode | undefined {
		return (
			this.content.find((section) => section.id === this.currentId) ??
			this.content.findLast(holdsCards) ??
			this.content.at(-1)
		);
	}
	override select(id: string | null, settings?: boolean) {
		super.select(id, settings);
		const where = id ? this.find(id) : undefined;
		const section = where?.parent ?? where?.node;
		if (section && kindOf(section) !== 'profile') this.currentId = section.id;
	}
	/** Where an element goes: the current section, or a new cards section right after it. */
	override cardSection(): PageNode {
		const current = this.section;
		if (current && holdsCards(current)) return current;
		return this.addSection('grid');
	}
	/** A new section goes after the current one. */
	override addSection(kind: SectionKind, at?: number, text = ''): PageNode {
		const current = this.section;
		const index = at ?? (current ? this.sections.indexOf(current) + 1 : this.sections.length);
		// The shared model drops an empty cards section when one is added at the end; not here.
		const id = super.addSection(kind, 0, text).id;
		this.move(this.sections, 0, Math.min(index, this.sections.length - 1));
		super.select(null);
		this.currentId = id;
		return this.find(id)!.node;
	}
	addList(source: ListSource) {
		this.setSource(this.addSection('list'), source);
	}
	/** The type of an element, for the ones this host knows. */
	typeOf(node: PageNode): ElementType | undefined {
		const find = (type?: string) => this.elements.find((entry) => entry.type === type);
		if (node.content?.as) return find(String(node.content.as));
		const look = node.presentation?.$type.split('#')[1];
		const kind = node.children ? '' : kindOf(node);
		if (kind === 'link')
			return look === 'icon' ? undefined : find(look === 'button' ? 'button' : 'link');
		if (kind === 'text') return find(look === 'heading' ? 'section' : 'text');
		if (kind === 'video')
			return find(node.content?.provider === 'youtube' ? 'youtubeVideo' : 'video');
		return find(
			(
				{ image: 'image', map: 'mapLocation', clock: 'clock', countdown: 'countdown' } as Record<
					string,
					string
				>
			)[kind]
		);
	}
	/** What a node is called in sheet titles. */
	nameOf(node: PageNode) {
		const kind = kindOf(node);
		if (!this.find(node.id)?.parent)
			return (
				{ grid: 'Cards', links: 'Links', list: 'List', text: 'Text', profile: 'Profile' }[
					kind as string
				] ?? 'Section'
			);
		return this.typeOf(node)?.meta.name ?? 'Card';
	}
	/** The elements that fit where the next one goes. Some only fit a grid. */
	get fitting() {
		const target =
			this.sections.find((section) => section.id === this.slot?.section) ?? this.section;
		const list = !!target && kindOf(target) === 'links';
		return this.elements.filter((entry) => !(list && entry.fits === 'grid'));
	}
	/** The element a pasted address is: a YouTube link is a video, a repository its contributors. */
	detect(text: string): { entry: ElementType; init: Record<string, unknown> } | undefined {
		const uri = text.trim();
		for (const entry of this.fitting) {
			const match = entry.create.fromUrl?.exec(uri);
			if (!match) continue;
			const key =
				entry.create.into ?? (entry.fields.some((field) => field.key === 'uri') ? 'uri' : '');
			return { entry, init: key ? { [key]: entry.create.into ? match[1] : uri } : {} };
		}
		const link = this.elements.find((entry) => entry.type === 'link');
		const name = host(uri).split('.').at(-2) ?? '';
		return (
			link && { entry: link, init: { uri, title: name && name[0].toUpperCase() + name.slice(1) } }
		);
	}
	addFromUrl(text: string) {
		const found = this.detect(text);
		return found && this.addElement(found.entry, found.init);
	}
	/** Add an element to the current section, at the place that was picked if one was. */
	addElement(entry: ElementType, init: Record<string, unknown> = {}) {
		const slot = this.slot;
		this.slot = null;
		const target =
			this.sections.find((section) => section.id === slot?.section && holdsCards(section)) ??
			this.cardSection();
		const id = `e${Date.now().toString(36)}${target.children?.length ?? 0}`;
		(target.children ??= []).push({
			id,
			kind: 'leaf',
			content: { ...contentOf(entry), ...init },
			...(entry.view === 'button' && { presentation: { $type: 'page.atmo.presentation#button' } }),
			...(entry.view === 'heading' && {
				presentation: { $type: 'page.atmo.presentation#heading' },
				style: { surface: 'transparent' }
			})
		});
		const node = target.children.at(-1)!;
		if (entry.view === 'image') this.uploads[id] = demoImage();
		if (kindOf(target) === 'grid') {
			for (const bp of ['default', 'wide'] as const) {
				const cols = columns(target, bp);
				const here = slot && bp === this.bp ? slot : undefined;
				// A place that was drawn with a size gives it to the element.
				const sized = here && here.width > 1 ? here : undefined;
				const width = Math.min(sized?.width ?? entry.size[0], cols);
				const height = sized?.height ?? entry.size[1];
				const cells = target.children.slice(0, -1).map((child) => cellOf(child, bp));
				const at = here ?? freeSlot(cells, cols, width, height);
				setCell(node, bp, { x: Math.min(at.x, cols - width), y: at.y, width, height });
				if (here) arrange(target, bp, id);
			}
		}
		// An element that shows nothing yet opens its settings.
		this.select(
			id,
			entry.fields.some((field) => field.required && !node.content?.[field.key])
		);
		return node;
	}
	override remove(id: string) {
		super.remove(id);
		// The shared model undoes a removal by hand; here it is a step like any other.
		if (this.undo) this.say(this.undo.label, () => this.undoStep(), 'Undo');
	}
	/** Move a card by cells, or resize it, without dragging. */
	nudge(node: PageNode, dx: number, dy: number, resize = false) {
		const section = this.find(node.id)?.parent;
		if (!section || kindOf(section) !== 'grid') return;
		const cell = cellOf(node, this.bp);
		setCell(
			node,
			this.bp,
			resize
				? { ...cell, width: Math.max(1, cell.width + dx), height: Math.max(1, cell.height + dy) }
				: { ...cell, x: cell.x + dx, y: Math.max(0, cell.y + dy) }
		);
		arrange(section, this.bp, node.id);
	}
	/** A section is called by the heading element at its top, if it starts with one. */
	sectionName = (section: PageNode) => {
		const first =
			section.children?.find((child) => cellOf(child, 'wide').y === 0) ?? section.children?.[0];
		const heading =
			first && this.typeOf(first)?.view === 'heading' ? String(first.content?.text ?? '') : '';
		return heading.trim() || titleOf(section);
	};

	// The profile, which each page shows or not.
	#profileIn(page: Page) {
		return page.sections.find((section) => kindOf(section) === 'profile');
	}
	get profileNode() {
		return this.#profileIn(this.page);
	}
	profileOf(page: Page = this.page): ProfilePosition {
		const node = this.#profileIn(page);
		return node ? (node.presentation?.position === 'side' ? 'side' : 'top') : 'none';
	}
	setProfile(page: Page, position: ProfilePosition) {
		const node = this.#profileIn(page);
		if (position === 'none') {
			if (node) page.sections.splice(page.sections.indexOf(node), 1);
		} else if (node) {
			node.presentation = { $type: 'page.atmo.presentation#profile', position };
		} else {
			page.sections.unshift({
				id: `profile-${page.uri.split('/').at(-1)}`,
				kind: 'leaf',
				preset: 'profile',
				content: { $type: 'page.atmo.content#profile' },
				presentation: { $type: 'page.atmo.presentation#profile', position }
			});
		}
	}
	get profilePosition(): ProfilePosition {
		return this.profileOf(this.page);
	}

	// Pages.
	override open(page: Page) {
		super.open(page);
		this.currentId = null;
		this.slot = null;
	}
	/** The pages of the site's menu, in order. It shows once there are two. */
	get menuPages() {
		const pages = this.openPages.filter((page) => this.menu.includes(page.uri));
		return pages.length > 1 ? pages : [];
	}
	/** A new page is an empty block grid, like a new site without the profile. */
	override addPage(title = '') {
		const name = title.trim() || 'New page';
		let path = slug(name);
		for (let n = 2; this.pages.some((page) => page.path === path); n++) path = `${slug(name)}-${n}`;
		const uri = `at://${this.did}/page.atmo.page/p${Date.now().toString(36)}`;
		this.pages.push({ uri, path, title: name, preset: 'bento', sections: [] });
		this.menu.push(uri);
		this.open(this.pages.at(-1)!);
		this.addSection('grid');
		return this.page;
	}
	movePage(from: number, to: number) {
		const open = this.page.uri;
		const list = this.openPages;
		const a = this.pages.indexOf(list[from]);
		const b = this.pages.indexOf(list[to]);
		if (a < 0 || b < 0 || a === b) return;
		this.pages.splice(b, 0, ...this.pages.splice(a, 1));
		this.current = this.pages.findIndex((page) => page.uri === open);
	}
	rename(page: Page, title: string) {
		// The address follows the title until it was given its own.
		if (page.uri !== this.home && page.path === slug(this.pageTitle(page))) page.path = slug(title);
		page.title = title;
	}
	setPath(page: Page, path: string) {
		page.path = slug(path);
	}
	setHome(page: Page) {
		const old = this.pages.find((other) => other.uri === this.home);
		if (old && old !== page) {
			old.title ??= 'Home';
			old.path = page.path;
		}
		page.path = '/';
		this.home = page.uri;
	}
	setInMenu(page: Page, on: boolean) {
		this.menu = on ? [...this.menu, page.uri] : this.menu.filter((uri) => uri !== page.uri);
	}
	removePage(page: Page) {
		if (page.uri === this.home) return;
		const open = this.page === page ? this.home : this.page.uri;
		this.pages.splice(this.pages.indexOf(page), 1);
		this.menu = this.menu.filter((uri) => uri !== page.uri);
		this.current = Math.max(
			0,
			this.pages.findIndex((other) => other.uri === open)
		);
		this.select(null);
	}

	// Publishing. Nothing is written; the states are what the real editor shows.
	publishNow(overwrite = false) {
		if (this.publish === 'saving') return;
		this.#commit();
		this.select(null);
		this.publish = 'saving';
		setTimeout(() => {
			const fail = overwrite ? null : this.#failNext;
			this.#failNext = null;
			if (fail === 'error') {
				this.publish = 'idle';
				return this.say("Couldn't publish", () => this.publishNow(), 'Try again');
			}
			if (fail) return void (this.publish = fail);
			this.#saved = JSON.stringify(this.doc);
			this.publish = 'idle';
			this.say('Published');
		}, 900);
	}
	/** After a conflict: load the other version and keep these edits as a draft. */
	reload() {
		this.#commit();
		this.draft = this.#now;
		// Stands in for the version published from somewhere else.
		const other = JSON.parse(this.#saved || this.#now) as Doc;
		other.profile.description = 'Edited on another device.';
		const json = JSON.stringify(other);
		this.#saved = json;
		this.#past = [];
		this.#future = [];
		this.#apply(json);
		this.publish = 'idle';
	}
	reapply() {
		if (!this.draft) return;
		this.#past.push(this.#now);
		this.#apply(this.draft);
		this.draft = null;
	}
	/** A short message at the bottom, with an optional action. */
	say(label: string, run?: () => void, action?: string) {
		const turn = ++this.#said;
		this.undo = { label, action, run: run && (() => ((this.undo = null), run())) };
		setTimeout(() => turn === this.#said && (this.undo = null), 5000);
	}
	dismissPublish() {
		this.publish = 'idle';
	}
}
