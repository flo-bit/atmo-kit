/** The core pack's pure card halves (E3). Exported from `@atmo-dev/kit/page-editor/core`. */
export {
	cardFallback,
	coreCardForNew,
	coreCardType,
	coreCardTypes,
	corePureCards,
	matchCoreCard,
	partsOf,
	type CardSettings,
	type CoreCardType
} from './cards.js';
export {
	applyCardEdit,
	applyPatchDifference,
	newCardNode,
	sameValue,
	writeColor,
	type NewCardOptions
} from './node.js';
export { readCard, TILES, type CardReading, type ReadContext } from './read.js';
export {
	CARD_KINDS,
	CONTRIBUTORS_PAGE,
	giphyPage,
	MAX_CONTRIBUTORS,
	PART_KEYS,
	TEXT_STYLE_KEYS,
	type CardKind,
	type Parts
} from './kinds.js';
export { drawingBlob, drawingSvg } from './drawing.js';
export { URL_HANDLERS } from './urls.js';
export { detectPlatform, platformHex, PLATFORM_HEX } from '../platforms.js';
export { KIND_LEVELS, matchCard, type CardMatchInfo } from './match.js';
