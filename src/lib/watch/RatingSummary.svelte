<script lang="ts" module>
	export type RatingSummaryProps = {
		/** The average, 1–10. Nothing is shown without it or without ratings. */
		score: number | null;
		count: number;
		/** Ratings per score, 1 to 10. */
		histogram: number[] | null;
		/** The average of the viewer's friends, shown next to it. */
		friendsScore?: number | null;
		friendsCount?: number;
	};
</script>

<script lang="ts">
	import { Star } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { starText } from './ratings.js';

	// Scores and ratings are on the 1–10 scale (half stars); shown as stars out of 5.
	let {
		score,
		count,
		histogram,
		friendsScore = null,
		friendsCount = 0
	}: RatingSummaryProps = $props();

	let max = $derived(Math.max(1, ...(histogram ?? [])));

	function plural(value: number, word: string) {
		return `${value.toLocaleString('en-US')} ${word}${value === 1 ? '' : 's'}`;
	}
</script>

{#snippet average(value: number, label: string, ariaLabel: string)}
	<div class="flex flex-col items-center" aria-label={ariaLabel} role="group">
		<span
			class="flex items-center gap-1 text-2xl font-semibold text-base-900 tabular-nums dark:text-white"
		>
			{(value / 2).toFixed(1)}
			<Icon img={Star} class="size-4 text-accent-400 [&_path]:fill-current" aria-hidden="true" />
		</span>
		<span class="text-[0.6875rem] text-base-600 dark:text-base-400" aria-hidden="true">{label}</span
		>
	</div>
{/snippet}

{#if score !== null && count > 0}
	<div class="flex items-end justify-center gap-5" data-testid="rating-summary">
		{#if histogram}
			<div class="flex flex-col gap-1" aria-hidden="true">
				<div class="flex h-10 w-36 items-end gap-0.5 sm:w-44">
					{#each histogram as value, index (index)}
						<div
							class="min-h-px flex-1 rounded-t-sm bg-base-300 transition-colors hover:bg-accent-400 dark:bg-base-400/70"
							style:height={`${(value / max) * 100}%`}
							title={`${plural(value, 'rating')} of ${starText(index + 1)}`}
						></div>
					{/each}
				</div>
				<div class="flex justify-between text-base-400 dark:text-base-500">
					<Icon img={Star} class="size-2.5 [&_path]:fill-current" />
					<span class="flex">
						{#each [1, 2, 3, 4, 5] as star (star)}
							<Icon img={Star} class="size-2.5 [&_path]:fill-current" />
						{/each}
					</span>
				</div>
			</div>
		{/if}

		{@render average(
			score,
			plural(count, 'rating'),
			`Average rating ${(score / 2).toFixed(1)} out of 5 from ${plural(count, 'rating')}`
		)}

		{#if friendsScore !== null && friendsCount > 0}
			{@render average(
				friendsScore,
				friendsCount === 1 ? '1 friend' : `${friendsCount} friends`,
				`Your friends' average ${(friendsScore / 2).toFixed(1)} out of 5 from ${plural(friendsCount, 'rating')}`
			)}
		{/if}
	</div>
{/if}
