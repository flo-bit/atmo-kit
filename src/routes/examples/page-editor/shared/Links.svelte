<script lang="ts">
	// A column of links (or any cards). Rows are reordered by their handle.
	import { Icon } from '#lib';
	import { Ellipsis, GripVertical } from '@sketchyicons/svelte';
	import { dragReorder, kindOf, type PageEditor, type PageNode } from './editor.svelte.js';
	import CardBody from './CardBody.svelte';

	let {
		ed,
		section,
		editable = true
	}: { ed: PageEditor; section: PageNode; editable?: boolean } = $props();
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50';
</script>

<div class="grid gap-2.5">
	{#each section.children ?? [] as node, index (node.id)}
		{@const selected = ed.selected === node.id}
		<div data-row class="group/row relative">
			{#if editable && kindOf(node) !== 'links'}
				<span
					aria-hidden="true"
					class={[
						'absolute top-1/2 -left-5 grid h-7 w-5 -translate-y-1/2 cursor-grab touch-none place-items-center text-base-500 sm:-left-7 sm:w-7',
						!selected && 'sm:opacity-0 sm:group-hover/row:opacity-100'
					]}
					onpointerdown={(event) =>
						dragReorder(event, index, (from, to) => ed.move(section.children!, from, to))}
					><Icon img={GripVertical} size={16} /></span
				>
			{/if}
			<div
				data-node={node.id}
				role="button"
				tabindex="0"
				aria-pressed={selected}
				class={[
					'relative rounded-(--pe-radius) outline-offset-2 outline-accent-600 focus-visible:outline-2 dark:outline-accent-400',
					selected && 'outline-2'
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.select(node.id);
				}}
				onkeydown={(event) => {
					if (event.target !== event.currentTarget) return;
					if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						ed.select(node.id);
					} else if (event.key === 'Backspace' || event.key === 'Delete') ed.remove(node.id);
				}}
			>
				<CardBody {ed} {node} row editing={selected && editable} />
				{#if selected && editable && ed.settingsButton && !ed.settingsOpen}
					<button
						type="button"
						aria-label="Settings"
						class={[handle, '-top-3 -right-3 cursor-pointer']}
						onpointerdown={(event) => event.stopPropagation()}
						onclick={(event) => {
							event.stopPropagation();
							ed.settingsOpen = true;
						}}><Icon img={Ellipsis} size={15} /></button
					>
				{/if}
			</div>
		</div>
	{/each}
</div>
