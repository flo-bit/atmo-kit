<script lang="ts">
	import PosterCard from '../lib/watch/PosterCard.svelte';
	import ReviewCard from '../lib/watch/ReviewCard.svelte';
	import type { MediaSummary, ReviewCardModel } from '../lib/watch-data.js';

	let { item, review }: { item: MediaSummary; review: ReviewCardModel } = $props();
</script>

<PosterCard {item} showTitle={false}>
	{#snippet actions(card, media)}
		<div data-testid="poster-actions" data-title={media.title}>{@render card()}</div>
	{/snippet}
</PosterCard>

<ReviewCard {review}>
	{#snippet posterActions(poster, media)}
		<div data-testid="review-poster-actions" data-title={media.title}>{@render poster()}</div>
	{/snippet}
</ReviewCard>
