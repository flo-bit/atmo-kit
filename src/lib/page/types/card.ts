/**
 * Card types as plugins (spec §3): one definition per type, keyed by node. A pure half (matching,
 * loading, settings, creation) and a lazy Svelte half (`view`, `settings`).
 *
 * Svelte is imported as types only, so this module stays importable from the pure entries.
 */
import type { Component } from 'svelte';
import type { Arrangement, GridCell, PageNode, PageTask } from './records.js';
import type { SourceReader } from './sources.js';

/** App services some card types need to be *created*. Rendering never needs them. */
export type ServiceName = 'giphy' | 'geocode' | 'instagram' | 'buttondown';

/**
 * How far the editor lets a person change a node of this type.
 * - `content`: its settings are edited.
 * - `look`: colour, caption and size only; the content is shown as the page shows it.
 * - `cell`: moved, resized and removed only (also every type the host does not allow).
 */
export type EditLevel = 'content' | 'look' | 'cell';

/** A size in grid units. */
export interface CellSize {
	width: number;
	height: number;
}

/** What `load` gets (spec §3.2). No `fetch`: every read goes through `sources`. */
export interface CardLoadContext {
	sources: SourceReader;
	/** The render's time, ISO 8601. `Date.now()` is forbidden in render code. */
	now: string;
	/**
	 * Only for `{ kind: 'clock', at }` (a countdown, the next event change). Every other dep is
	 * recorded by `sources`.
	 *
	 * Decision (E1): typed as clock-only so a hand-recorded read does not compile.
	 */
	deps: { add(dep: { kind: 'clock'; at: string }): void };
}

/**
 * What `live.load` gets: browser only, after mount, never recorded, never in stored HTML.
 *
 * Decision (E1): a live read also goes through a `SourceReader` (with no recorder), so the
 * host's allowed origins and budget still apply in the browser.
 */
export interface LiveContext {
	sources: SourceReader;
	now: string;
	signal: AbortSignal;
}

/** Props of a card type's view. */
export interface CardViewProps<Data = unknown, Live = unknown> {
	node: PageNode;
	/** What `load` returned; undefined when it has no `load`, failed, or has not run. */
	data: Data | undefined;
	/** The latest `live.load` result; undefined during SSR, before the first answer, or with `features.live: false`. */
	live: Live | undefined;
	/** True inside the editor's frame: no navigation, no autoplay, no focus traps. */
	editing: boolean;
}

/**
 * A change to a node, as `write` returns it. Only the keys present are set; `undefined` removes
 * the field. The core writes the *difference* between `write(read(node))` and
 * `write(newSettings)` into the node, so fields the type does not know survive.
 *
 * Decision (E1): `id`, `placement` and the look (`label`, `style.surface`, `style.color`,
 * `style.rotation`) are not part of a patch: they are the core's (`setCell`, `setStyle`).
 * `style` here carries only the text style (`align`, `verticalAlign`, `textSize`).
 */
export interface NodePatch {
	kind?: PageNode['kind'];
	preset?: PageNode['preset'];
	content?: PageNode['content'];
	presentation?: PageNode['presentation'];
	/** Every `write` of a `content`-level type returns one; the core checks it. */
	fallback?: PageNode['fallback'];
	inputs?: PageNode['inputs'];
	generatedChildren?: PageNode['generatedChildren'];
	children?: PageNode['children'];
	layout?: PageNode['layout'];
	style?: Pick<NonNullable<PageNode['style']>, 'align' | 'verticalAlign' | 'textSize'>;
	/** Work the save must do for these fields (uploads, handles). `page` and `node` are set by the core. */
	tasks?: PageTask[];
}

/**
 * What `write` gets.
 *
 * Decision (E1): `tasks` are returned in the patch, not pushed into the context (today's
 * `PartsContext.todo`), so `write` stays a pure function of its arguments.
 */
export interface WriteContext {
	/** The site owner. */
	did: string;
	/** Record key of the page the node is on (the key tasks are filed under). */
	page: string;
	/** The node's id. */
	node: string;
}

/** One control of a card type's default settings UI. `key` names a property of `Settings`. */
export type SettingsField<Settings = Record<string, unknown>> = {
	key: Extract<keyof Settings, string>;
	label: string;
	/** Short help under the control. */
	hint?: string;
	/** Hidden when this returns false (a size picker only for headings). */
	when?: (settings: Settings) => boolean;
} & (
	| { kind: 'text'; placeholder?: string; multiline?: boolean; maxLength?: number }
	/** Stored as entered; `write` validates it (`isSafeUri`) and returns `{ error }` if not. */
	| { kind: 'url'; placeholder?: string }
	| { kind: 'toggle' }
	| { kind: 'select'; options: { value: string; label: string }[] }
	/**
	 * An image: the value is a URL (`https:`, `data:image/*`, or a blob URL the editor made) or
	 * an existing `page.atmo.defs#image`. `write` turns a URL into an `uploadImage` task.
	 */
	| { kind: 'image'; accept?: string[] }
	/** A colour name or `page.atmo.theme#color`, chosen from the theme's ramps. */
	| { kind: 'colour' }
	| { kind: 'number'; min?: number; max?: number; step?: number }
	/** An account: a handle as typed or a DID. `write` files a `resolveHandle` task for a handle. */
	| { kind: 'handle'; placeholder?: string }
);

export type SettingsFieldKind = SettingsField['kind'];

/** Props of a custom settings component (`CardType.settings`). */
export interface SettingsProps<Settings> {
	node: PageNode;
	/** The current settings; replace, don't mutate. */
	settings: Settings;
	/** Propose new settings. The editor calls `write` and shows its `error`, if any. */
	onchange: (settings: Settings) => void;
}

/**
 * The pure half of a card type: matching, loading, settings and creation, without the Svelte
 * parts. E3 (step 8a) builds these; a `CardType` adds `view` and `settings` to one.
 *
 * Decision (E1 follow-up): named now so the pure halves can be written, tested and imported from
 * `page-editor/core` before any view exists. Registries hold full `CardType`s.
 */
export interface PureCardType<Settings = Record<string, unknown>, Data = unknown, Live = unknown> {
	/** Unique in a registry: 'link', 'spotify', 'github-profile' … */
	type: string;
	/** Whether a node belongs to this type: content `$type`, presentation, embed provider, source shape. */
	match(node: PageNode): boolean;
	/**
	 * Among matching types the highest wins (a Spotify embed over a plain embed). Default 0.
	 * Decision (E1): ties go to the type registered first.
	 */
	priority?: number;
	level: EditLevel;

	/** Data the view needs, through `ctx.sources` only. Must return JSON (no Dates, Maps, classes). */
	load?(node: PageNode, ctx: CardLoadContext): Promise<Data | undefined>;
	/** Browser-only data (now playing, live status). Never during SSR, never recorded. */
	live?: {
		load(node: PageNode, ctx: LiveContext): Promise<Live>;
		/** Seconds between reloads while shown. Absent: loaded once. */
		every?: number;
	};

	/** Settings of a node. Total: never throws, unknown fields are ignored. */
	read(node: PageNode): Settings;
	/** The node fields these settings decide, or why they cannot be stored (shown to the person). */
	write(settings: Settings, ctx: WriteContext): NodePatch | { error: string };
	/** The default settings UI. Where it appears is the editor UI's choice. */
	fields?: SettingsField<Settings>[];

	/** How new nodes of this type start. Absent: the type is never offered in the add menu. */
	create?: {
		/** A blank card of this type, before the person fills anything in. */
		blank?(): Settings;
		/** Settings from a pasted or dropped URL; null when the URL is not this type's. */
		fromUrl?(url: URL): Settings | null;
		/** Settings from a pasted or dropped file; null when the file is not this type's. */
		fromFile?(file: File): Settings | null;
		/** Among types that accept the same URL or file the highest wins. Default 0. */
		priority?: number;
	};
	/** Services needed to *create* this type; offered only when `host.services` has all of them. */
	needs?: ServiceName[];

	/**
	 * In grid units, for the `default` (narrow) arrangement unless `wide` is given.
	 * Decision (E1): spec's `Cell` is `CellSize`; `wide` optional per arrangement.
	 */
	size?: {
		min?: CellSize;
		max?: CellSize;
		default?: CellSize;
		wide?: { min?: CellSize; max?: CellSize; default?: CellSize };
		/** Default true. */
		resizable?: boolean;
	};
	/** Origins this type's view loads from; `registry.csp()` returns the union. */
	csp?: CardCsp;
	meta: {
		/** Shown in the add menu. */
		name: string;
		/**
		 * An SVG string, trusted (it is code, not stored data).
		 * Decision (E1): kept as a string like Blento's cards today, not a component, so the pure
		 * half needs no Svelte.
		 */
		icon: string;
		/** Add-menu group; also what `registry.offer()` filters on. */
		group?: string;
		keywords?: string[];
	};
}

/**
 * One card type: its pure half plus the lazy Svelte parts. `Settings` is the editor's view of a
 * node; `Data` what `load` returns (JSON); `Live` what `live.load` returns.
 */
export interface CardType<
	Settings = Record<string, unknown>,
	Data = unknown,
	Live = unknown
> extends PureCardType<Settings, Data, Live> {
	/** The view, loaded lazily. Heavy dependencies are imported inside it, never at module top. */
	view: () => Promise<{ default: Component<CardViewProps<Data, Live>> }>;
	/** Escape hatch for the few types that need their own (Draw, Map, Photo gallery). Wins over `fields`. */
	settings?: () => Promise<{ default: Component<SettingsProps<Settings>> }>;
}

/** Origins a card type needs, per CSP directive. Exact origins (`https://www.youtube.com`), no paths. */
export interface CardCsp {
	frame?: string[];
	img?: string[];
	media?: string[];
	connect?: string[];
}

/**
 * A card type of unknown settings, data and live types, as a registry holds it.
 *
 * Decision (E1): `any` here (not `unknown`) because `CardType` is contravariant in `Settings`;
 * with `unknown`, a `CardType<{ href: string }>` would not fit in a registry.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyCardType = CardType<any, any, any>;

/** A pure card half of unknown settings, data and live types (see `AnyCardType`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyPureCardType = PureCardType<any, any, any>;

/** What a node renders as and how far it can be edited. */
export type CardMatch =
	| { type: AnyCardType; level: EditLevel }
	/** No allowed type matches: render `node.fallback` (or nothing); editable at `cell` level. */
	| { type: null; level: 'cell' };

/** The card types an app shows and offers (spec §3.3). `createCardRegistry` is in `page-load`. */
export interface CardRegistry {
	readonly types: readonly AnyCardType[];
	/** The highest-priority allowed type that matches. */
	match(node: PageNode): CardMatch;
	byType(type: string): AnyCardType | undefined;
	/** Types offered for creation: they have `create` and every service they `need` is available. */
	offered(services: Partial<Record<ServiceName, unknown>> | undefined): AnyCardType[];
	/** Settings from a URL, from the highest-priority type that accepts it. */
	fromUrl(url: URL): { type: AnyCardType; settings: unknown } | null;
	fromFile(file: File): { type: AnyCardType; settings: unknown } | null;
	/** The union of all types' `csp`, deduplicated and sorted. */
	csp(): Required<CardCsp>;
	/**
	 * A registry that still renders every type but offers (`offered`, `fromUrl`, `fromFile`) only
	 * the ones that pass `keep`.
	 *
	 * Decision (E1): `offer` narrows creation, not rendering. To not render a type at all, leave
	 * it out of `createCardRegistry`; its nodes then show their fallback.
	 */
	offer(keep: (type: AnyCardType) => boolean): CardRegistry;
}

/** The arrangement a size applies to. Re-exported for card types that size per arrangement. */
export type { Arrangement, GridCell };
