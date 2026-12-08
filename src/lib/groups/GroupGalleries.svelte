<script lang="ts" generics="T extends GroupGallery">
	import { Images } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import type { GroupGallery } from '../groups-data.js';
	import { focus, recess } from '../styles.js';
	import { cn } from '../utils.js';

	// Galleries of photos in a group: each one's first photo, its title, who made it and how
	// many photos it holds. The app says where a gallery opens and serves the covers.
	let {
		galleries,
		href,
		empty = 'No galleries yet',
		class: className
	}: {
		galleries: readonly T[];
		href: (gallery: T) => string;
		empty?: string;
		class?: string;
	} = $props();
</script>

{#if galleries.length}
	<ul class={cn('grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3', className)}>
		{#each galleries as gallery (gallery.uri)}
			{@const by = gallery.author.name || gallery.author.handle}
			<li class="relative min-w-0">
				<div class={cn('aspect-square overflow-hidden rounded-lg', recess)}>
					{#if gallery.cover}
						<img
							src={gallery.cover.src}
							alt={gallery.cover.alt ?? ''}
							loading="lazy"
							decoding="async"
							class="size-full object-cover"
						/>
					{:else}
						<span class="flex size-full items-center justify-center text-base-500">
							<Icon img={Images} size={28} />
						</span>
					{/if}
				</div>
				<a
					href={href(gallery)}
					class={cn(
						'mt-2 block truncate rounded-sm text-[15px] leading-snug font-medium after:absolute after:inset-0',
						focus
					)}>{gallery.title}</a
				>
				<!-- The name gives way on a narrow tile; the count is always shown whole. -->
				<p class="flex gap-1 text-sm text-base-600 dark:text-base-400">
					{#if by}<span class="truncate">{by}</span><span aria-hidden="true">·</span>{/if}
					<span class="shrink-0"
						>{gallery.photoCount} {gallery.photoCount === 1 ? 'photo' : 'photos'}</span
					>
				</p>
			</li>
		{/each}
	</ul>
{:else}
	<p class="py-10 text-center text-sm text-base-600 dark:text-base-400">{empty}</p>
{/if}
