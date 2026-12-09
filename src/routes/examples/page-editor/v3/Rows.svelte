<script lang="ts">
	// A cards section shown as a list: one element per row. Rows are reordered by their handle or
	// with the arrow keys. A text is a plain row, the rest keep their card.
	import { Icon, RichText, RichTextEditor } from '#lib';
	import { parseRichText } from '#lib/richtext.js';
	import { Ellipsis, GripVertical, Plus } from '@sketchyicons/svelte';
	import { dragReorder, kindOf, type PageNode } from '../shared/editor.svelte.js';
	import CardBody from '../shared/CardBody.svelte';
	import type { Editor } from './editor.svelte.js';

	let {
		ed,
		section,
		touch,
		onadd,
		onkey
	}: {
		ed: Editor;
		section: PageNode;
		touch: boolean;
		onadd: (section: PageNode, element: HTMLElement) => void;
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	let rows = $derived(section.children ?? []);
	const prose =
		'leading-relaxed [&_h1]:pe-heading [&_h2]:pe-heading [&_h1]:text-2xl [&_h2]:text-xl [&_h1]:font-semibold [&_h2]:font-semibold';
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50';

	function keys(event: KeyboardEvent, node: PageNode, index: number) {
		if (event.target !== event.currentTarget || onkey(event, node)) return;
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!step || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		const target = event.currentTarget as HTMLElement;
		ed.move(rows, index, index + step);
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>(`[data-node="${target.dataset.node}"]`)?.focus()
		);
	}
</script>

<div class="grid gap-2.5">
	{#each rows as node, index (node.id)}
		{@const selected = ed.selected === node.id}
		<div data-row class="group/row relative">
			<span
				aria-hidden="true"
				class={[
					'absolute top-1/2 -left-5 grid h-9 w-5 -translate-y-1/2 cursor-grab touch-none place-items-center text-base-500',
					!selected && !touch && 'opacity-0 group-hover/row:opacity-100'
				]}
				onpointerdown={(event) => dragReorder(event, index, (from, to) => ed.move(rows, from, to))}
				><Icon img={GripVertical} size={16} /></span
			>
			<div
				data-node={node.id}
				role="button"
				tabindex="0"
				aria-pressed={selected}
				aria-label={kindOf(node) === 'text' ? 'Text' : undefined}
				class={[
					'relative rounded-(--pe-radius) outline-offset-2 outline-accent-600 focus-visible:outline-2 dark:outline-accent-400',
					selected && 'outline-2'
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.select(node.id);
				}}
				onkeydown={(event) => keys(event, node, index)}
			>
				{#if kindOf(node) === 'text' && node.content}
					<div class="px-1 py-2">
						{#if selected}
							<RichTextEditor
								bind:value={node.content.text}
								markdown
								label="Text"
								placeholder="Write something"
								class={prose}
							/>
						{:else if node.content.text}
							<RichText
								content={parseRichText(node.content.text, { markdown: true })}
								class={prose}
							/>
						{:else}
							<p class="opacity-50">Write something</p>
						{/if}
					</div>
				{:else}
					<CardBody {ed} {node} row editing={selected} />
				{/if}
				{#if selected && !touch && !ed.settingsOpen}
					<button
						type="button"
						aria-label="Settings"
						data-settings-button
						class={[handle, '-top-3 -right-3 cursor-pointer']}
						onclick={(event) => {
							event.stopPropagation();
							ed.settingsOpen = true;
						}}><Icon img={Ellipsis} size={15} /></button
					>
				{/if}
			</div>
		</div>
	{/each}
	{#each rows.length ? [0] : [0, 1, 2] as index (index)}
		<button
			type="button"
			data-free
			aria-label="Add here"
			tabindex={index ? -1 : 0}
			class={[
				'grid h-14 cursor-pointer place-items-center rounded-(--pe-radius) border border-dashed border-base-400 text-base-500 outline-offset-2 outline-accent-600 hover:border-accent-600 hover:text-accent-700 focus-visible:outline-2 dark:border-base-600 dark:text-base-400 dark:outline-accent-400 dark:hover:border-accent-400 dark:hover:text-accent-300',
				index && 'opacity-50',
				rows.length && !touch && 'opacity-0 hover:opacity-100 focus-visible:opacity-100'
			]}
			onclick={(event) => {
				event.stopPropagation();
				onadd(section, event.currentTarget);
			}}
			>{#if !index}<Icon img={Plus} size={20} />{/if}</button
		>
	{/each}
</div>
