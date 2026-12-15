<script lang="ts">
	import { Button } from '#lib';
	import { AtmosphereLogo, atmoWatch, bluesky, atmoGarden } from '#lib/logos.js';

	let { compact = false }: { name: string; compact?: boolean } = $props();
	let mono = $state(false);
</script>

<div class="flex flex-wrap items-center gap-4">
	{#each [atmoWatch, bluesky, atmoGarden] as logo (logo.id)}
		<AtmosphereLogo {logo} {mono} size={32} />
	{/each}
	{#if !compact}
		<Button size="sm" variant="secondary" aria-pressed={mono} onclick={() => (mono = !mono)}>
			Mono
		</Button>
	{/if}
</div>
