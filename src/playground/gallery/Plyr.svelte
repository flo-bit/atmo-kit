<script lang="ts">
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import { PlyrPlayer, PlyrCard } from '#lib/plyr.js';
	import { single, localAudio } from '../plyr.js';
	let { compact = false }: { name: string; compact?: boolean } = $props();
	const player = new PlyrPlayer({ localAudio });
	onDestroy(() => player.destroy());
</script>

<div class="w-full max-w-md">
	<div class="h-44"><PlyrCard {player} item={single} variant="vinyl" /></div>
	{#if !compact}<a class="mt-3 block text-sm underline" href={resolve('/plyr')}
			>Compare sizes and try a plyr.fm link</a
		>{/if}
</div>
