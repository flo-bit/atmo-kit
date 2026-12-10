<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { WatchLinks } from './links.js';
	import type { MediaSummary } from './types.js';

	export type PosterCardProps = {
		item: MediaSummary;
		/** The title under the poster; without it, the poster alone is the link. */
		showTitle?: boolean;
		/** Stars over the poster's bottom edge; 0 shows the shade alone. */
		rating?: number;
		nofollow?: boolean;
		/** Where it leads. Defaults to the title's page on atmo.watch. */
		links?: Partial<WatchLinks>;
		/** Wraps the card, e.g. in the app's poster actions: render `card` inside. */
		actions?: Snippet<[card: Snippet, item: MediaSummary]>;
	};
</script>

<script lang="ts">
	import { posterUrl } from './images.js';
	import { linkTarget, withWatchLinks } from './links.js';
	import PosterPlaceholder from './PosterPlaceholder.svelte';
	import Rating from './Rating.svelte';

	let {
		item,
		showTitle = true,
		rating,
		nofollow = false,
		links,
		actions
	}: PosterCardProps = $props();
	let itemUrl = $derived(withWatchLinks(links).media(item));
	let target = $derived(linkTarget(itemUrl, nofollow));
</script>

{#snippet card()}
	<div class="group relative">
		<div
			class="pointer-events-none relative z-20 aspect-2/3 w-full overflow-hidden rounded-md border border-base-200 bg-base-100 transition-opacity duration-75 group-hover:opacity-75 dark:border-base-800 dark:bg-base-900/50"
		>
			{#if item.poster}
				<img
					src={posterUrl(item.poster, 'w342')}
					alt="Poster for {item.title}"
					class="size-full object-cover object-center"
					loading="lazy"
					draggable="false"
				/>
			{:else}
				<PosterPlaceholder title={item.title} year={item.year} />
			{/if}
			{#if rating !== undefined}
				<div
					class="absolute inset-0 bg-linear-to-b from-transparent via-black/10 to-black/70"
				></div>
				<div class="absolute right-0 bottom-2 left-0 flex justify-center">
					<Rating {rating} />
				</div>
			{/if}
		</div>

		{#if showTitle}
			<h3 class="mt-2 text-sm font-medium text-base-900 sm:text-base dark:text-base-50">
				<a href={itemUrl} {...target} data-sveltekit-preload-data="hover">
					<span aria-hidden="true" class="absolute inset-0"></span>
					<span class="line-clamp-2">{item.title}</span>
				</a>
			</h3>
		{:else}
			<a
				href={itemUrl}
				{...target}
				aria-label={item.title}
				class="absolute inset-0 z-30"
				data-sveltekit-preload-data="hover"
			></a>
		{/if}
	</div>
{/snippet}

{#if actions}
	{@render actions(card, item)}
{:else}
	{@render card()}
{/if}
