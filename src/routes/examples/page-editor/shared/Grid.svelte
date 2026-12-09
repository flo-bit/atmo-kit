<script lang="ts">
	// A card grid. With `free`, cards are dragged to a place and resized from their corner; the
	// others make room. On touch screens a selected card gets a handle for moving, so the page
	// still scrolls.
	import { Icon } from '#lib';
	import { Ellipsis, Move, MoveDiagonal2 } from '@sketchyicons/svelte';
	import {
		arrange,
		cellOf,
		columns,
		setCell,
		type Cell,
		type PageEditor,
		type PageNode
	} from './editor.svelte.js';
	import CardBody from './CardBody.svelte';

	let {
		ed,
		section,
		free = true,
		editable = true
	}: { ed: PageEditor; section: PageNode; free?: boolean; editable?: boolean } = $props();

	const GAP = 12;
	let width = $state(0);
	let cols = $derived(columns(section, ed.bp));
	let unit = $derived(Math.max(1, (width - GAP * (cols - 1)) / cols));
	let rowHeight = $derived(section.layout?.rows === 'square' ? unit : 150);
	let rows = $derived(
		Math.max(
			0,
			...(section.children ?? []).map((node) => cellOf(node, ed.bp).y + cellOf(node, ed.bp).height)
		)
	);
	let dragging = $state<string | null>(null);

	function gesture(event: PointerEvent, node: PageNode, mode: 'move' | 'resize') {
		if (!free || !editable || event.button !== 0) return;
		const direct = event.currentTarget !== event.target || mode === 'resize';
		// A finger on the card itself scrolls the page; its handles move and resize it.
		if (event.pointerType !== 'mouse' && !(event.currentTarget as HTMLElement).dataset.handle)
			return;
		if ((event.target as HTMLElement).closest('[contenteditable=true], input, textarea')) return;
		if (direct || mode === 'move') event.preventDefault();
		event.stopPropagation();
		const start = { x: event.clientX, y: event.clientY };
		const from = cellOf(node, ed.bp);
		const before = (section.children ?? []).map((child) => [child, cellOf(child, ed.bp)] as const);
		let last = '';
		const onMove = (moveEvent: PointerEvent) => {
			const dx = moveEvent.clientX - start.x;
			const dy = moveEvent.clientY - start.y;
			if (!dragging && Math.hypot(dx, dy) < 5) return;
			dragging = node.id;
			const stepX = Math.round(dx / (unit + GAP));
			const stepY = Math.round(dy / (rowHeight + GAP));
			const next: Cell =
				mode === 'move'
					? {
							...from,
							x: Math.max(0, Math.min(cols - from.width, from.x + stepX)),
							y: Math.max(0, from.y + stepY)
						}
					: {
							...from,
							width: Math.max(1, Math.min(cols - from.x, from.width + stepX)),
							height: Math.max(1, from.height + stepY)
						};
			const key = JSON.stringify(next);
			if (key === last) return;
			last = key;
			for (const [child, cell] of before) setCell(child, ed.bp, cell);
			setCell(node, ed.bp, next);
			arrange(section, ed.bp, node.id);
		};
		const stop = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', stop);
			window.removeEventListener('pointercancel', stop);
			// The click that ends a drag is not a selection.
			if (dragging) setTimeout(() => (dragging = null));
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', stop);
		window.addEventListener('pointercancel', stop);
	}
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 touch-none dark:border-base-700 dark:bg-base-900 dark:text-base-50';
</script>

<div
	bind:clientWidth={width}
	class="relative"
	style:height="{rows * rowHeight + Math.max(0, rows - 1) * GAP}px"
>
	{#each section.children ?? [] as node (node.id)}
		{@const cell = cellOf(node, ed.bp)}
		{@const selected = ed.selected === node.id}
		<div
			data-node={node.id}
			role="button"
			tabindex="0"
			aria-pressed={selected}
			class={[
				'group/card absolute rounded-(--pe-radius) outline-offset-2 outline-accent-600 select-none focus-visible:outline-2 dark:outline-accent-400',
				selected && 'outline-2',
				dragging === node.id ? 'z-20 cursor-grabbing opacity-90' : 'transition-all duration-150',
				editable && free && 'sm:cursor-grab'
			]}
			style:left="{cell.x * (unit + GAP)}px"
			style:top="{cell.y * (rowHeight + GAP)}px"
			style:width="{cell.width * unit + (cell.width - 1) * GAP}px"
			style:height="{cell.height * rowHeight + (cell.height - 1) * GAP}px"
			onpointerdown={(event) => gesture(event, node, 'move')}
			onclick={(event) => {
				event.stopPropagation();
				if (!dragging) ed.select(node.id);
			}}
			onkeydown={(event) => {
				if (event.target !== event.currentTarget) return;
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					ed.select(node.id);
				} else if (event.key === 'Backspace' || event.key === 'Delete') ed.remove(node.id);
			}}
		>
			<CardBody {ed} {node} editing={selected && editable} />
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
			{#if free && editable}
				{#if selected}
					<span
						data-handle="move"
						aria-hidden="true"
						class={[handle, '-top-3 -left-3 sm:hidden']}
						onpointerdown={(event) => gesture(event, node, 'move')}
						><Icon img={Move} size={15} /></span
					>
				{/if}
				<span
					data-handle="resize"
					aria-hidden="true"
					class={[
						handle,
						'-right-3 -bottom-3 cursor-nwse-resize',
						!selected && 'hidden sm:group-hover/card:grid'
					]}
					onpointerdown={(event) => gesture(event, node, 'resize')}
					><Icon img={MoveDiagonal2} size={15} /></span
				>
			{/if}
		</div>
	{/each}
</div>
