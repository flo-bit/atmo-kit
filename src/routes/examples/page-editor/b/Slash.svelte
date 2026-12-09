<script lang="ts">
	// The line you type on. "/" opens the menu of blocks, a pasted link becomes a card, and
	// anything else becomes text.
	import { Icon, IconButton, Input } from '#lib';
	import { FilePlus, Plus, type IconNode } from '@sketchyicons/svelte';
	import { kindOf, looksLikeLink, sectionTypes, type PageEditor } from '../shared/editor.svelte.js';

	let {
		ed,
		at,
		focused = false,
		ondone
	}: { ed: PageEditor; at: number; focused?: boolean; ondone?: () => void } = $props();

	let value = $state('');
	let active = $state(0);
	let input = $state<HTMLInputElement | null>(null);
	$effect(() => {
		if (focused) input?.focus();
	});

	/** Cards go into the cards block above the line, or start a new one here. */
	const cards = () => {
		const above = ed.sections[at - 1];
		return above && ['grid', 'links'].includes(kindOf(above)) ? above : ed.addSection('grid', at);
	};
	type Item = { label: string; icon: IconNode; hint?: string; run: () => void };
	const items = $derived<Item[]>([
		...ed.cardTypes.map((type) => ({
			label: type.label,
			icon: type.icon,
			run: () => void ed.addCard(type.id, {}, cards())
		})),
		...sectionTypes.map((type) => ({
			label: type.label,
			icon: type.icon,
			hint: 'Section',
			run: () => void ed.addSection(type.id, at)
		})),
		{ label: 'Page', icon: FilePlus, hint: 'New', run: () => void ed.addPage() }
	]);
	let query = $derived(value.startsWith('/') ? value.slice(1).trim().toLowerCase() : null);
	let shown = $derived(
		query === null ? [] : items.filter((item) => item.label.toLowerCase().includes(query ?? ''))
	);
	$effect(() => {
		if (active >= shown.length) active = 0;
	});
	let menuOpen = $derived(shown.length > 0);
	$effect(() => {
		if (menuOpen) input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
	});
	function run(item?: Item) {
		const text = value.trim();
		value = '';
		if (item) item.run();
		else if (looksLikeLink(text)) {
			ed.addLink(text, cards());
			ed.select(ed.selected, false);
		} else if (text) ed.addSection('text', at, text);
		else return;
		ondone?.();
	}
</script>

<div class="relative flex items-center gap-1">
	<IconButton
		size="sm"
		label="Add a block"
		class="-ml-10 max-sm:ml-0"
		onclick={() => {
			value = value.startsWith('/') ? '' : '/';
			input?.focus();
		}}><Icon img={Plus} size={18} /></IconButton
	>
	<Input
		bind:ref={input}
		bind:value
		aria-label="Add to the page"
		placeholder="Type / for blocks, or paste a link"
		autocomplete="off"
		class="border-transparent bg-transparent shadow-none hover:border-transparent dark:border-transparent dark:bg-transparent dark:shadow-none dark:hover:border-transparent"
		onkeydown={(event) => {
			if (event.key === 'Enter') {
				event.preventDefault();
				run(query === null ? undefined : shown[active]);
			} else if (event.key === 'Escape') {
				value = '';
				ondone?.();
			} else if (shown.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
				event.preventDefault();
				active = (active + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
			}
		}}
	/>
	{#if shown.length}
		<ul
			role="listbox"
			aria-label="Blocks"
			class="absolute top-full left-0 z-30 mt-1 max-h-72 w-64 overflow-y-auto rounded-panel border border-base-300 bg-base-50 p-1.5 text-base-950 dark:border-base-800 dark:bg-base-900 dark:text-base-50"
		>
			{#each shown as item, index (item.label + (item.hint ?? ''))}
				<li role="option" aria-selected={index === active}>
					<button
						type="button"
						class={[
							'flex w-full cursor-pointer items-center gap-2.5 rounded-ui px-2.5 py-2 text-left text-[.8125rem]',
							index === active &&
								'bg-[color-mix(in_srgb,var(--base-100)_75%,var(--base-200))] dark:bg-base-950'
						]}
						onpointerenter={() => (active = index)}
						onclick={() => run(item)}
					>
						<Icon img={item.icon} size={17} />{item.label}
						{#if item.hint}<span class="ml-auto text-xs text-base-500">{item.hint}</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
