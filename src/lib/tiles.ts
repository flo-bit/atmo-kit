/** DASL web tiles (mini-apps) played inside a page. Apps own data, moderation and routes. */
export * from './tiles-data.js';
export const TILE_WRITE_CONFIRMATION_VERSION = 1;
export const TILE_CONTEXT_BLOB_VERSION = 1;
export const TILE_DATA_REQUEST_VERSION = 1;
/** TilePlayer notifies viewport hosts after the first connected startup. */
export const TILE_VIEWPORT_READY_VERSION = 1;
export type { TileContextBlob } from './tiles/context-blob.js';
export {
	TILE_ATPROTO_VERSION,
	TILE_TRUSTED_EVENT_VERSION,
	TILE_TRUSTED_PUBLISHER_VERSION,
	type TileAtproto,
	type TileWrite,
	type TileWriteDescription
} from './tiles/atproto.js';
export { mountTilePreview, type TilePreviewOptions } from './tiles/preview.js';
export type { TileNetwork } from './tiles/network.js';
export {
	DEFAULT_TILE_LOAD_DOMAIN,
	TileHostError,
	createTileHost,
	defaultTileHost,
	type TileHost,
	type TileHostOptions
} from './tiles/host.js';
export { default as TilePlayer } from './tiles/TilePlayer.svelte';
export type { TileAuthor, TilePlayerProps } from './tiles/TilePlayer.svelte';
export { readTileTheme, type TileTheme, type TileThemePayload } from './tiles/theme.js';
export {
	tileLinkEmbed,
	type TileLinkEmbedOptions,
	type TileLinkEmbedRef,
	type TileVerdict,
	type TileVerdictContext
} from './tiles/link-embed.js';
