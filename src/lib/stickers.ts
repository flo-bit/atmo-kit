export { default as StickerPicker } from './stickers/StickerPicker.svelte';
export { default as Sticker } from './stickers/Sticker.svelte';
export { default as StickerMaterialPicker } from './stickers/StickerMaterialPicker.svelte';
export { default as StickerBook } from './stickers/StickerBook.svelte';
export { default as StickerPage } from './stickers/StickerPage.svelte';
export { default as StickerPocket } from './stickers/StickerPocket.svelte';
export { default as BookskySticker } from './stickers/BookskySticker.svelte';
export type { StickerPageController } from './stickers/StickerPage.svelte';
export * from './stickers-data.js';
export * from './stickers-render.js';

export type StickerRendition = {
	cid: string;
	mimeType: 'image/png' | 'image/webp';
	width?: number;
	height?: number;
};

export type StickerSelection = {
	uri: string;
	cid: string;
	name: string;
	alt: string;
	sticker?: StickerRendition;
	inline?: StickerRendition;
	rendition: StickerRendition;
};

export type StickerOption = Omit<StickerSelection, 'rendition'> & { previewUrl: string };

export type StickerQuery = {
	source: 'saved' | 'created' | 'explore';
	query: string;
	cursor?: string;
	signal: AbortSignal;
};

export type StickerProvider = (
	request: StickerQuery
) => Promise<{ items: readonly StickerOption[]; cursor?: string }>;

export type StickerPickerProps = {
	provider?: StickerProvider;
	onselect: (selection: StickerSelection) => void;
	onupload?: () => void;
	sources?: readonly StickerQuery['source'][];
};
