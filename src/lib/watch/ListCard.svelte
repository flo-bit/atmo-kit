<script lang="ts" module>
	import type { WatchLinks } from './links.js';
	import type { MediaListModel } from './types.js';

	export type ListCardProps = {
		list: MediaListModel;
		/** Where it leads. Defaults to the list's page on atmo.watch. */
		links?: Partial<WatchLinks>;
	};
</script>

<script lang="ts">
	import { posterUrl } from './images.js';
	import { linkTarget, withWatchLinks } from './links.js';
	import PosterPlaceholder from './PosterPlaceholder.svelte';

	let { list, links }: ListCardProps = $props();
	let listUrl = $derived(withWatchLinks(links).list(list));
</script>

<article class="group min-w-0">
	<a
		href={listUrl}
		{...linkTarget(listUrl)}
		class="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400"
	>
		<div
			class="flex h-24 gap-1 overflow-hidden rounded-lg bg-base-100 p-1 transition-opacity group-hover:opacity-75 dark:bg-base-900"
		>
			{#each list.previewItems as item, index (`${item.creativeWorkType}:${item.tmdbId}:${index}`)}
				<div
					class="aspect-2/3 h-full shrink-0 overflow-hidden rounded-sm bg-base-200 dark:bg-base-800"
				>
					{#if item.poster}
						<img
							src={posterUrl(item.poster, 'w185')}
							alt=""
							class="size-full object-contain"
							loading="lazy"
						/>
					{:else}
						<PosterPlaceholder title={item.title} class="p-1 text-[10px] leading-tight" />
					{/if}
				</div>
			{/each}
		</div>

		<h3
			class="mt-3 truncate text-sm font-semibold text-base-900 transition-colors group-hover:text-accent-600 dark:text-white dark:group-hover:text-accent-300"
		>
			{list.name}
		</h3>
		<p class="mt-1 text-xs text-base-600 dark:text-base-400">
			{list.itemCount}
			{list.itemCount === 1 ? 'item' : 'items'}
		</p>
	</a>
</article>
