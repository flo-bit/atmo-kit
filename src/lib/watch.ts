/** Films and shows on atmo.watch: stars, posters, reviews and lists, plus everything in `watch-data`. */
export * from './watch-data.js';
export { default as Rating } from './watch/Rating.svelte';
export type { RatingProps } from './watch/Rating.svelte';
export { default as RatingInput } from './watch/RatingInput.svelte';
export type { RatingInputProps } from './watch/RatingInput.svelte';
export { default as RatingSummary } from './watch/RatingSummary.svelte';
export type { RatingSummaryProps } from './watch/RatingSummary.svelte';
export { default as PosterPlaceholder } from './watch/PosterPlaceholder.svelte';
export type { PosterPlaceholderProps } from './watch/PosterPlaceholder.svelte';
export { default as PosterCard } from './watch/PosterCard.svelte';
export type { PosterCardProps } from './watch/PosterCard.svelte';
export { default as PosterGrid } from './watch/PosterGrid.svelte';
export type { PosterGridProps } from './watch/PosterGrid.svelte';
export { default as ReviewCard } from './watch/ReviewCard.svelte';
export type { ReviewCardProps, ReviewLikes } from './watch/ReviewCard.svelte';
export { default as ListCard } from './watch/ListCard.svelte';
export type { ListCardProps } from './watch/ListCard.svelte';
export {
	watchReviewLinkEmbed,
	type ReviewLinkEmbedOptions,
	type ReviewLinkEmbedRef
} from './watch/link-embed.js';
