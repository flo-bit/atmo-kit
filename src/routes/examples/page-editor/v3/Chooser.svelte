<script lang="ts">
	// The one place things are added from: elements for the current section, sections, a page.
	import { Button, Icon, Input, Tabs } from '#lib';
	import { CalendarDays, LayoutGrid, List, Newspaper, Rss, Type } from '@sketchyicons/svelte';
	import { looksLikeLink } from '../shared/editor.svelte.js';
	import type { Editor } from './editor.svelte.js';

	let {
		ed,
		tab = $bindable('elements'),
		ondone
	}: { ed: Editor; tab?: string; ondone: () => void } = $props();

	let link = $state('');
	let invalid = $state(false);
	let title = $state('');
	let items = $derived([
		{ value: 'elements', label: 'Elements' },
		...(ed.several ? [{ value: 'sections', label: 'Sections' }] : []),
		{ value: 'page', label: 'Page' }
	]);
	const sections = [
		{ label: 'Cards', icon: LayoutGrid, add: () => ed.addSection('grid') },
		{ label: 'Links', icon: List, add: () => ed.addSection('links') },
		{ label: 'Text', icon: Type, add: () => ed.addSection('text') },
		{ label: 'Posts', icon: Rss, add: () => ed.addList('posts') },
		{ label: 'Blog', icon: Newspaper, add: () => ed.addList('blog') },
		{ label: 'Events', icon: CalendarDays, add: () => ed.addList('events') }
	];
	// Close first: adding selects the new thing, which may open its settings.
	const done = (add: () => void) => {
		ondone();
		add();
		// A new text is ready to type into.
		setTimeout(() => {
			const id = ed.selected ?? ed.currentId;
			const added = document.querySelector<HTMLElement>(`[data-node="${id}"]`);
			added?.scrollIntoView({ block: 'center', behavior: 'smooth' });
			added?.querySelector<HTMLElement>('[contenteditable=true]')?.focus({ preventScroll: true });
		}, 80);
	};
	const tile =
		'flex cursor-pointer flex-col items-center gap-1.5 rounded-ui px-1 py-2.5 text-xs text-base-700 outline-accent-700 hover:bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] hover:text-base-950 focus-visible:outline-2 dark:text-base-300 dark:outline-accent-300 dark:hover:bg-base-950 dark:hover:text-base-50';
</script>

<Tabs {items} bind:value={tab} label="Add" class="[&>[role=tabpanel]]:pt-4">
	{#snippet children(value)}
		{#if value === 'elements'}
			<div class="grid gap-3">
				<form
					novalidate
					onsubmit={(event) => {
						event.preventDefault();
						const uri = link.trim();
						invalid = !looksLikeLink(uri);
						if (!invalid) done(() => ed.addLink(uri) && ed.select(ed.selected, false));
					}}
				>
					<Input
						aria-label="Link"
						aria-invalid={invalid}
						placeholder="Paste a link"
						inputmode="url"
						autocomplete="off"
						bind:value={link}
						oninput={() => (invalid = false)}
					/>
				</form>
				<div class="grid grid-cols-4 gap-1">
					{#each ed.cardTypes as type (type.id)}
						<button type="button" class={tile} onclick={() => done(() => ed.addCard(type.id))}>
							<Icon img={type.icon} />{type.label}
						</button>
					{/each}
				</div>
			</div>
		{:else if value === 'sections'}
			<div class="grid grid-cols-3 gap-1">
				{#each sections as section (section.label)}
					<button type="button" class={tile} onclick={() => done(section.add)}>
						<Icon img={section.icon} />{section.label}
					</button>
				{/each}
			</div>
		{:else}
			<form
				class="flex gap-2"
				onsubmit={(event) => {
					event.preventDefault();
					done(() => ed.addPage(title));
				}}
			>
				<Input aria-label="Page title" placeholder="Page title" bind:value={title} />
				<Button type="submit" class="shrink-0">Add page</Button>
			</form>
		{/if}
	{/snippet}
</Tabs>
