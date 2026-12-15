/**
 * Canvas 2D sticker materials without a framework. Importing is safe on the server; calling
 * needs a browser. Artwork pixels are never read, so cross-origin images work.
 */
export {
	STICKER_REST_LIGHT,
	createStickerSurface,
	renderSticker,
	type StickerArtwork,
	type StickerLight,
	type StickerRegion,
	type StickerRenderOptions
} from './stickers/surface.js';
export {
	driveSticker,
	laminateSticker,
	lightSticker,
	type StickerLaminateOptions
} from './stickers/laminate.js';
export { peelSticker, type StickerPeelOptions } from './stickers/peel.js';
export { curlSticker, type StickerCurlOptions } from './stickers/curl.js';
export { stickerMaterials, type StickerMaterial } from './stickers/data.js';
export { createBookskySurface } from './stickers/booksky-surface.js';
export {
	BOOK_TILT,
	projectTilt,
	requestStickerOrientation,
	stickerOrientationAvailable,
	unprojectTilt
} from './stickers/tilt.js';
