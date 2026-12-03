import { resolveSize, type MaslSizing, type SizeLimits, type TileSize } from '@dasl/tile-lexicon';

export type { MaslSizing, SizeLimits, TileSize };
export type TileSizing = Partial<MaslSizing>;
export type TilePresentation = 'inline' | 'fullscreen';

/** The least height a running tile is given here; the shared floor (48px) is under it. */
export const TILE_MIN_HEIGHT = 160;
/** The shape of a tile that asks for no size. */
export const TILE_ASPECT = 16 / 9;
/** The height of a compact card (`TilePlayer`'s `compact`), in pixels. */
export const TILE_COMPACT_HEIGHT = 56;

const positive = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;

/**
 * The host's limits on a tile's size. The width is not the tile's to choose: it is the column
 * (inline) or the window (full screen). Inline, the height is capped so that the tile fits in
 * the window with `chrome` pixels of the app's own bars around it; full screen, the tile gets
 * exactly the space under the bar.
 */
export function tileLimits({
	width,
	viewportHeight,
	chrome = 0,
	fullscreen = false
}: {
	width: number;
	viewportHeight: number;
	/** Height the app's own UI keeps on screen: its bars and, full screen, the tile's bar. */
	chrome?: number;
	fullscreen?: boolean;
}): SizeLimits {
	const w = positive(Math.floor(width));
	const room = Math.max(TILE_MIN_HEIGHT, Math.floor((positive(viewportHeight) ?? 0) - chrome));
	return {
		...(w ? { minWidth: w, maxWidth: w } : {}),
		minHeight: fullscreen ? room : Math.min(TILE_MIN_HEIGHT, room),
		maxHeight: room
	};
}

/** A manifest's `sizing` without its width: the width is the host's. */
const heightOnly = (sizing: TileSizing | undefined): TileSizing => ({
	...sizing,
	width: undefined,
	minWidth: undefined,
	maxWidth: undefined
});

/**
 * The size a tile starts at, before it has asked for anything: the height its manifest is
 * designed for, or the default shape at this width, settled by the rules every tile host
 * shares (`resolveSize`).
 */
export function tileStartSize(
	sizing: TileSizing | undefined,
	width: number,
	limits: SizeLimits
): TileSize {
	const w = positive(width) ?? 320;
	return resolveSize({
		sizing: heightOnly(sizing),
		limits,
		fallback: { width: w, height: Math.round(w / TILE_ASPECT) }
	});
}

/**
 * Whether a tile says it does not work in the space an inline frame has: its manifest's
 * minimum width is over the column's, or its minimum height over what fits on screen.
 */
export function needsFullscreen(sizing: TileSizing | undefined, inline: SizeLimits): boolean {
	const minWidth = positive(sizing?.minWidth);
	const minHeight = positive(sizing?.minHeight);
	return Boolean(
		(minWidth && inline.maxWidth && minWidth > inline.maxWidth) ||
		(minHeight && inline.maxHeight && minHeight > inline.maxHeight)
	);
}

/**
 * How a tile is shown when it starts. The host's choice comes first: `fullscreen` is always
 * full screen. Where the host shows tiles inline, a tile whose declared minimum does not fit
 * opens full screen, unless the host has turned full screen off.
 */
export function tilePresentation({
	host = 'inline',
	allowFullscreen = true,
	sizing,
	inline
}: {
	host?: TilePresentation;
	allowFullscreen?: boolean;
	sizing?: TileSizing;
	inline: SizeLimits;
}): TilePresentation {
	if (host === 'fullscreen') return 'fullscreen';
	return allowFullscreen && needsFullscreen(sizing, inline) ? 'fullscreen' : 'inline';
}
