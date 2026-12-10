<script lang="ts" module>
	export type RatingProps = {
		/** 1–10, shown as half stars; 0 shows nothing. */
		rating: number;
		/** The size of one star. */
		size?: string;
	};
</script>

<script lang="ts">
	import { Star } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { cn } from '../utils.js';
	import { ratingLabel, ratingStars } from './ratings.js';

	// Rating 0 means a review without a rating: show nothing.
	let { rating, size = 'size-4' }: RatingProps = $props();
	let starRating = $derived(ratingStars(rating));

	function fillFor(star: number) {
		return Math.max(0, Math.min(1, starRating - star + 1));
	}
</script>

{#snippet starIcon(className: string)}
	<Icon img={Star} class={cn(className, '[&_path]:fill-current')} />
{/snippet}

{#if rating > 0}
	<div class="flex items-center" role="img" aria-label={ratingLabel(rating)}>
		{#each [1, 2, 3, 4, 5] as star (star)}
			{@const fill = fillFor(star)}
			<span class={cn('relative block shrink-0', size)}>
				{@render starIcon(
					'absolute inset-0 size-full stroke-base-500 text-base-300 dark:stroke-base-500 dark:text-base-600'
				)}

				{#if fill > 0}
					<span class="absolute inset-y-0 left-0 overflow-hidden" style:width={`${fill * 100}%`}>
						{@render starIcon(cn(size, 'max-w-none stroke-accent-400 text-accent-500'))}
					</span>
				{/if}
			</span>
		{/each}
	</div>
{/if}
