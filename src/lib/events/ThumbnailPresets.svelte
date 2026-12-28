<script lang="ts">
	import EventCoverArt from './thumbnails/EventCoverArt.svelte';
	import { eventCoverDesigns, type EventCoverDesign } from './thumbnails/designs.js';

	let {
		name,
		dateStr,
		accent,
		seed,
		selected,
		onselect
	}: {
		name: string;
		dateStr: string;
		accent: string;
		seed: number;
		selected: EventCoverDesign | null;
		onselect: (key: EventCoverDesign) => void;
	} = $props();

	function shuffle() {
		const choices = eventCoverDesigns.filter((key) => key !== selected);
		onselect(choices[Math.floor(Math.random() * choices.length)]);
	}
</script>

<div class="flex flex-col gap-3">
	<div
		class="flex items-center justify-between text-xs font-medium text-base-600 dark:text-base-400"
	>
		Preset thumbnails
		<button type="button" class="cursor-pointer hover:underline" onclick={shuffle}>Shuffle</button>
	</div>
	<div class="grid grid-cols-3 gap-2">
		{#each eventCoverDesigns as key (key)}
			<button
				type="button"
				aria-label="Use {key} preset thumbnail"
				aria-pressed={selected === key}
				class="aspect-square cursor-pointer overflow-hidden rounded-xl border-2 transition-colors
					{selected === key
					? 'border-accent-500'
					: 'border-base-200 hover:border-accent-400 dark:border-base-700 dark:hover:border-accent-500'}"
				onclick={() => onselect(key)}
			>
				<EventCoverArt design={key} {seed} name={name.trim() || 'Event'} date={dateStr} {accent} />
			</button>
		{/each}
	</div>
</div>
