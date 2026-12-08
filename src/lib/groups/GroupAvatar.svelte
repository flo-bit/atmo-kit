<script lang="ts">
	import { UsersRound } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import { cn } from '../utils.js';

	// A group's picture on a rounded square, or a group icon when it has none. Square, so
	// groups read apart from people, whose pictures are round.
	let {
		name,
		src,
		size = 44,
		class: className
	}: {
		/** The group's name, for screen readers. */
		name: string;
		/** Address of the picture. */
		src?: string;
		size?: number;
		class?: string;
	} = $props();
	let failedSrc = $state<string>();
</script>

{#if src && src !== failedSrc}
	<img
		{src}
		alt={name}
		width={size}
		height={size}
		style:width="{size}px"
		style:height="{size}px"
		class={cn('shrink-0 rounded-[28%] bg-base-200 object-cover dark:bg-base-800', className)}
		onerror={() => (failedSrc = src)}
	/>
{:else}
	<span
		role="img"
		aria-label={name}
		style:width="{size}px"
		style:height="{size}px"
		class={cn(
			'grid shrink-0 place-items-center rounded-[28%] bg-accent-100 text-accent-800 dark:bg-[color-mix(in_srgb,var(--accent-950)_65%,var(--base-950))] dark:text-accent-300',
			className
		)}
	>
		<Icon img={UsersRound} size={Math.round(size * 0.5)} />
	</span>
{/if}
