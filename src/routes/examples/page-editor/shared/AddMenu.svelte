<script lang="ts">
	// What can be added. Cards come from the app; sections and pages are the "more".
	import { Button, Icon, Input } from '#lib';
	import { FilePlus } from '@sketchyicons/svelte';
	import { looksLikeLink, sectionTypes, type PageEditor, type PageNode } from './editor.svelte.js';

	let {
		ed,
		into,
		more = true,
		ondone
	}: {
		ed: PageEditor;
		/** The section new cards go to. Without it the editor picks one. */
		into?: PageNode;
		/** Offer sections and pages too. */
		more?: boolean;
		ondone?: () => void;
	} = $props();

	let link = $state('');
	// Read before the menu closes: adding selects the new card, which may open its settings.
	const done = (add: () => void) => {
		ondone?.();
		add();
	};
	const tile =
		'flex cursor-pointer flex-col items-center gap-1.5 rounded-ui px-1 py-2.5 text-xs text-base-700 hover:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] hover:text-base-950 dark:text-base-300 dark:hover:bg-base-950 dark:hover:text-base-50';
</script>

<div class="grid gap-3">
	<form
		onsubmit={(event) => {
			event.preventDefault();
			if (!looksLikeLink(link.trim())) return;
			const uri = link.trim();
			link = '';
			done(() => ed.addLink(uri, into)?.id && ed.select(ed.selected, false));
		}}
	>
		<Input aria-label="Link" placeholder="Paste a link" inputmode="url" bind:value={link} />
	</form>
	<div class="grid grid-cols-4 gap-1">
		{#each ed.cardTypes as type (type.id)}
			<button type="button" class={tile} onclick={() => done(() => ed.addCard(type.id, {}, into))}>
				<Icon img={type.icon} />{type.label}
			</button>
		{/each}
	</div>
	{#if more}
		<div class="grid grid-cols-4 gap-1 border-t border-base-300 pt-3 dark:border-base-800">
			{#each sectionTypes as type (type.id)}
				<button type="button" class={tile} onclick={() => done(() => ed.addSection(type.id))}>
					<Icon img={type.icon} />{type.label}
				</button>
			{/each}
		</div>
		<Button variant="ghost" size="sm" class="justify-start" onclick={() => done(() => ed.addPage())}
			><Icon img={FilePlus} size={16} />New page</Button
		>
	{/if}
</div>
