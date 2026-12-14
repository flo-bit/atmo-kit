<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Logo } from './mark.js';

	let {
		logo,
		size = 24,
		mono = false,
		alt = logo?.name ?? '',
		class: className,
		fallback
	}: {
		logo: Logo | null | undefined;
		size?: number;
		mono?: boolean;
		/** Defaults to the brand name. Pass an empty string for decorative use. */
		alt?: string;
		class?: string;
		fallback?: Snippet;
	} = $props();
</script>

{#if !logo}
	{@render fallback?.()}
{:else if logo.mono && (mono || !logo.hasColor)}
	<span
		class={className}
		role={alt ? 'img' : undefined}
		aria-label={alt || undefined}
		aria-hidden={alt ? undefined : true}
		style:width="{size}px"
		style:height="{size}px"
		style:mask-image={`url("${logo.mono}")`}
	></span>
{:else}
	<img class={className} src={logo.src} {alt} width={size} height={size} />
{/if}

<style>
	span {
		display: inline-block;
		background-color: currentColor;
		mask-size: contain;
		mask-repeat: no-repeat;
		mask-position: center;
	}
</style>
