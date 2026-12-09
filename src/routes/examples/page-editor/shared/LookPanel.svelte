<script lang="ts">
	import { PalettePicker, ToggleGroup, ToggleGroupItem } from '#lib';
	import { looks, type PageEditor, type Theme } from './editor.svelte.js';
	import './page.css';

	let { ed }: { ed: PageEditor } = $props();
</script>

<div class="grid gap-5">
	<div class="grid grid-cols-4 gap-2" role="group" aria-label="Look">
		{#each looks as look (look)}
			<button
				type="button"
				aria-pressed={ed.theme.look === look}
				class="group cursor-pointer text-center text-xs text-base-600 capitalize aria-pressed:text-base-950 dark:text-base-400 dark:aria-pressed:text-base-50"
				onclick={() => (ed.theme.look = look)}
			>
				<span
					data-look={look}
					class="pe-page mb-1.5 grid gap-1 rounded-ui border border-base-300 p-2 group-aria-pressed:border-accent-600 group-aria-pressed:outline group-aria-pressed:outline-accent-600 dark:border-base-800 dark:group-aria-pressed:border-accent-400 dark:group-aria-pressed:outline-accent-400"
				>
					<span class="pe-heading text-left text-sm leading-none font-semibold">Aa</span>
					<span class="pe-card h-4 !shadow-none" style:border-radius="min(var(--pe-radius), 6px)"
					></span>
					<span
						class="pe-button h-2.5 !shadow-none"
						style:border-radius="min(var(--pe-button-radius), 6px)"
					></span>
				</span>
				{look}
			</button>
		{/each}
	</div>
	<PalettePicker bind:accent={ed.theme.accent} bind:base={ed.theme.base} />
	<ToggleGroup
		class="w-fit"
		aria-label="Mode"
		value={ed.theme.scheme}
		onValueChange={(value) => value && (ed.theme.scheme = value as Theme['scheme'])}
	>
		<ToggleGroupItem value="auto">Auto</ToggleGroupItem>
		<ToggleGroupItem value="light">Light</ToggleGroupItem>
		<ToggleGroupItem value="dark">Dark</ToggleGroupItem>
	</ToggleGroup>
</div>
