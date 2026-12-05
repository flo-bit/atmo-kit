<script lang="ts">
	import PhotoLightbox from '../lib/components/PhotoLightbox.svelte';
	import type { Photo } from '../lib/media.js';
	let { photos, wrap = false }: { photos: Photo[]; wrap?: boolean } = $props();
	let open = $state(true);
	let index = $state(0);
	let pressed = $state<string>();
</script>

<PhotoLightbox {photos} bind:open bind:index>
	{#snippet photo({ index, current, image })}
		{#if wrap}
			<div data-lightbox-photo data-testid="slide-{index}" data-current={current}>
				{@render image()}
			</div>
		{:else}
			{@render image()}
		{/if}
	{/snippet}
	{#snippet actions({ photo })}
		<button type="button" onclick={() => (pressed = photo.alt)}>Act</button>
	{/snippet}
</PhotoLightbox>
<output data-testid="pressed">{pressed ?? ''}</output>
