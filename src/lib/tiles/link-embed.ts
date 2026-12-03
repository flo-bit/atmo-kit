import type { LinkEmbed, LinkEmbedLoadOptions } from '../embeds/types.js';
import type { TileCard } from './card.js';
import type { TileHost } from './host.js';
import { parseTilePointer, type TilePointer } from './pointer.js';
import { TILE_COMPACT_HEIGHT, type TilePresentation } from './sizing.js';

/** The app's moderation verdict on a tile: by `pointer.did`, and by whoever wrote the link. */
export type TileVerdict = {
	playable?: boolean;
	reason?: string;
	warning?: string;
	/**
	 * Not known yet, e.g. while an account is looked up: nothing of the tile is shown, a
	 * compact card keeps its room, and `loadCard` waits.
	 */
	pending?: boolean;
	/**
	 * Nothing of the tile is shown and the link stays as written: hiding labels, failed
	 * lookups. `loadCard` is not called.
	 */
	hidden?: boolean;
};

/** Where a tile's link is: `by` is the DID of the account that wrote it, when the place says. */
export type TileVerdictContext = { by?: string };

export type TileLinkEmbedOptions = {
	/**
	 * The card's words, picture and author, e.g. `loadTileCard`. Loaded ahead with
	 * `loadLinkEmbedData` on the server, and in the browser when it was not. Resolve to null
	 * when there is no such tile; the line then stays text.
	 */
	loadCard?: (pointer: TilePointer, options: LinkEmbedLoadOptions) => Promise<TileCard | null>;
	/**
	 * Moderation by `pointer.did`, and by `context.by`, the account that wrote the link (a chat
	 * message's sender, a comment's author) where the place gives it. Combined with a verdict in
	 * the card: either can block, and this one's `reason` and `warning` win. Playable unless one
	 * says no. Called again when what it reads changes, so it can read the app's state.
	 */
	verdict?: (
		pointer: TilePointer,
		card: TileCard | null | undefined,
		context: TileVerdictContext
	) => TileVerdict | undefined;
	/** The app's author link, a path: `(did, handle) => `/profile/${handle ?? did}``. */
	authorHref?: (did: string, handle?: string) => string | undefined;
	host?: TileHost;
	/**
	 * A small card that opens the tile over the page, as `TilePlayer`'s `compact`. Always so in
	 * a chat (`StreamChat`), which asks for it itself.
	 */
	compact?: boolean;
	presentation?: TilePresentation;
	allowFullscreen?: boolean;
	chrome?: number;
	top?: number | string;
};

export type TileLinkEmbedRef = { pointer: TilePointer; options: TileLinkEmbedOptions };

/** The app's verdict. One that throws shows nothing of the tile: moderation fails closed. */
export function askVerdict(
	options: TileLinkEmbedOptions,
	pointer: TilePointer,
	card: TileCard | null | undefined,
	context: TileVerdictContext
): TileVerdict | undefined {
	try {
		return options.verdict?.(pointer, card, context);
	} catch {
		return { hidden: true };
	}
}

// One function for every such embed, so that its component is loaded once.
const load = () => import('./TileLinkEmbed.svelte');

/**
 * A line that is nothing but a tile's at-URI (`at://<did>/ing.dasl.masl/<rkey>`), shown as a
 * `TilePlayer`. Only the card loads when it is shown; the tile itself still waits for Play.
 */
export function tileLinkEmbed(
	options: TileLinkEmbedOptions = {}
): LinkEmbed<TileLinkEmbedRef, TileCard> {
	const { loadCard } = options;
	return {
		id: 'tile',
		label: 'mini-app',
		// Tiles have no web address of their own yet.
		match: () => null,
		matchAtUri: ({ uri }) => {
			const pointer = parseTilePointer(uri);
			return pointer ? { pointer, options } : null;
		},
		load,
		// The card is the app's (`loadCard`); the tile itself waits for Play.
		requests: 'app',
		compactHeight: TILE_COMPACT_HEIGHT,
		...(loadCard
			? {
					data: async (ref, loadOptions) => {
						// Ahead, on the server, as in the browser: no card for a tile whose moderation is
						// not known or says to show nothing. The browser asks again once it is known.
						const verdict = askVerdict(options, ref.pointer, undefined, { by: loadOptions.by });
						if (verdict?.pending || verdict?.hidden) throw new Error('Moderation not known');
						return loadCard(ref.pointer, loadOptions);
					}
				}
			: {})
	};
}
