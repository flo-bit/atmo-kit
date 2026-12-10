<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { WatchLinks } from './links.js';
	import type { MediaSummary } from './types.js';

	export type PosterGridProps = {
		items: readonly MediaSummary[];
		class?: string;
		nofollow?: boolean;
		/** Where the posters lead. Defaults to the titles' pages on atmo.watch. */
		links?: Partial<WatchLinks>;
		/** Wraps each card, e.g. in the app's poster actions: render `card` inside. */
		actions?: Snippet<[card: Snippet, item: MediaSummary]>;
	};
</script>

<script lang="ts">
	import { cn } from '../utils.js';
	import { mediaKey } from './media.js';
	import PosterCard from './PosterCard.svelte';

	let { items, class: className, nofollow = false, links, actions }: PosterGridProps = $props();
</script>

<div class={cn('mt-6 grid grid-cols-3 gap-4 sm:grid-cols-3 lg:grid-cols-5', className)}>
	<!-- A list can hold a title twice. -->
	{#each items as item, index (`${mediaKey(item)}:${index}`)}
		<PosterCard {item} showTitle={false} {nofollow} {links} {actions} />
	{/each}
</div>
