import type { LinkEmbed, LinkEmbedLoadOptions } from '../embeds/types.js';
import type { TileCard } from './card.js';
import type { TileHost } from './host.js';
import { parseTilePointer, type TilePointer } from './pointer.js';
import type { TilePresentation } from './sizing.js';

/** The app's moderation verdict on a tile, by `pointer.did`. */
export type TileVerdict = { playable?: boolean; reason?: string; warning?: string };

export type TileLinkEmbedOptions = {
	/**
	 * The card's words, picture and author, e.g. `loadTileCard`. Loaded ahead with
	 * `loadLinkEmbedData` on the server, and in the browser when it was not. Resolve to null
	 * when there is no such tile; the line then stays text.
	 */
	loadCard?: (pointer: TilePointer, options: LinkEmbedLoadOptions) => Promise<TileCard | null>;
	/**
	 * Moderation by `pointer.did`. Combined with a verdict in the card: either can block, and
	 * this one's `reason` and `warning` win. Playable unless one says no.
	 */
	verdict?: (pointer: TilePointer, card: TileCard | null | undefined) => TileVerdict;
	/** The app's author link, a path: `(did, handle) => `/profile/${handle ?? did}``. */
	authorHref?: (did: string, handle?: string) => string | undefined;
	host?: TileHost;
	presentation?: TilePresentation;
	allowFullscreen?: boolean;
	chrome?: number;
	top?: number | string;
};

export type TileLinkEmbedRef = {
	pointer: TilePointer;
	options: TileLinkEmbedOptions;
	/** The embed itself, for the app's `clickToLoad` test. */
	embed: LinkEmbed<TileLinkEmbedRef, TileCard>;
};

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
	const embed: LinkEmbed<TileLinkEmbedRef, TileCard> = {
		id: 'tile',
		label: 'mini-app',
		// Tiles have no web address of their own yet.
		match: () => null,
		matchAtUri: ({ uri }) => {
			const pointer = parseTilePointer(uri);
			return pointer ? { pointer, options, embed } : null;
		},
		load,
		// The card is the app's (`loadCard`); the tile itself waits for Play.
		requests: 'app',
		...(loadCard ? { data: (ref, loadOptions) => loadCard(ref.pointer, loadOptions) } : {})
	};
	return embed;
}
