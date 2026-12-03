/**
 * DASL web tiles (mini-apps) without UI: pointers, sizing rules, the run cap and browser
 * support. No Svelte and no loader, so it is safe on the server.
 */
export { TILE_COLLECTION, isTileDid, parseTilePointer, type TilePointer } from './tiles/pointer.js';
export {
	TILE_ASPECT,
	TILE_COMPACT_HEIGHT,
	TILE_MIN_HEIGHT,
	needsFullscreen,
	tileLimits,
	tilePresentation,
	tileStartSize,
	type MaslSizing,
	type SizeLimits,
	type TilePresentation,
	type TileSize,
	type TileSizing
} from './tiles/sizing.js';
export { TileRuns } from './tiles/runs.js';
export { tileProblem, tileSupport, type TileSupport } from './tiles/support.js';
export { loadTileCard, tileCardFrom, type TileCard, type TileCardOptions } from './tiles/card.js';
