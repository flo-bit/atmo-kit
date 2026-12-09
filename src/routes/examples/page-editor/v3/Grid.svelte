<script lang="ts">
	// The block grid. Free places show as dashed slots that add a block there. Blocks are dragged
	// and resized from their corner with a mouse; on touch a selected block gets a move handle and
	// the size buttons in the bar. Arrow keys move, Shift and arrow keys resize.
	import { Icon } from '#lib';
	import { Ellipsis, Move, MoveDiagonal2, Plus } from '@sketchyicons/svelte';
	import {
		arrange,
		cellOf,
		columns,
		setCell,
		type Cell,
		type PageNode
	} from '../shared/editor.svelte.js';
	import CardBody from '../shared/CardBody.svelte';
	import Card from './Card.svelte';
	import type { Editor } from './editor.svelte.js';

	let {
		ed,
		section,
		touch,
		onslot,
		onkey
	}: {
		ed: Editor;
		section: PageNode;
		touch: boolean;
		/** A free place was picked. */
		onslot: (section: PageNode, cell: Cell, element: HTMLElement) => void;
		/** Keys every card shares (Enter, Delete, Escape). Returns true when handled. */
		onkey: (event: KeyboardEvent, node: PageNode) => boolean;
	} = $props();

	const GAP = 12;
	let width = $state(0);
	let bp = $derived(ed.bp);
	let cols = $derived(columns(section, bp));
	let unit = $derived(Math.max(1, (width - GAP * (cols - 1)) / cols));
	let rowHeight = $derived(section.layout?.rows === 'square' ? unit : 150);
	let cards = $derived(section.children ?? []);
	let cells = $derived(cards.map((node) => cellOf(node, bp)));
	let dragging = $state<string | null>(null);

	const hit = (a: Cell, b: Cell) =>
		a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
	// A new grid shows a few places of different sizes, so it reads as blocks to arrange.
	let starters = $derived.by(() => {
		const shapes: Cell[] =
			cols >= 8
				? [
						{ x: 0, y: 0, width: 2, height: 2 },
						{ x: 2, y: 0, width: 4, height: 2 },
						{ x: 6, y: 0, width: 2, height: 2 }
					]
				: [
						{ x: 0, y: 0, width: 2, height: 2 },
						{ x: 2, y: 0, width: 2, height: 2 },
						{ x: 0, y: 2, width: 4, height: 2 }
					];
		if (cards.length >= shapes.length || dragging) return [];
		return shapes.filter((shape) => !cells.some((cell) => hit(cell, shape)));
	});
	let cardRows = $derived(Math.max(0, ...cells.map((cell) => cell.y + cell.height)));
	let rows = $derived(
		Math.max(
			cardRows + (dragging ? 1 : 0),
			...starters.map((cell) => cell.y + cell.height),
			cards.length ? 0 : 2
		)
	);
	let free = $derived.by(() => {
		const list: Cell[] = [];
		for (let y = 0; y < rows; y++)
			for (let x = 0; x < cols; x++) {
				const cell = { x, y, width: 1, height: 1 };
				if (![...cells, ...starters].some((other) => hit(other, cell))) list.push(cell);
			}
		return list;
	});
	const box = (cell: Cell) =>
		`left:${cell.x * (unit + GAP)}px;top:${cell.y * (rowHeight + GAP)}px;width:${
			cell.width * unit + (cell.width - 1) * GAP
		}px;height:${cell.height * rowHeight + (cell.height - 1) * GAP}px`;

	function gesture(event: PointerEvent, node: PageNode, mode: 'move' | 'resize') {
		if (event.button !== 0) return;
		const onHandle = !!(event.currentTarget as HTMLElement).dataset.handle;
		// A finger on the card itself scrolls the page; its handle moves it.
		if (touch && !onHandle) return;
		if ((event.target as HTMLElement).closest('[contenteditable=true], input, textarea')) return;
		if (onHandle) event.preventDefault();
		event.stopPropagation();
		const start = { x: event.clientX, y: event.clientY };
		const from = cellOf(node, bp);
		const before = cards.map((child) => [child, cellOf(child, bp)] as const);
		let last = '';
		const onMove = (moveEvent: PointerEvent) => {
			const dx = (moveEvent.clientX - start.x) / ed.zoom;
			const dy = (moveEvent.clientY - start.y) / ed.zoom;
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
			for (const [child, cell] of before) setCell(child, bp, cell);
			setCell(node, bp, next);
			arrange(section, bp, node.id);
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
	function keys(event: KeyboardEvent, node: PageNode) {
		if (event.target !== event.currentTarget || onkey(event, node)) return;
		const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
			event.key
		];
		if (!step || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		ed.nudge(node, step[0], step[1], event.shiftKey);
	}
	// Handles keep their size when the page is shown smaller.
	const handle =
		'absolute z-10 grid size-(--handle) place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 touch-none dark:border-base-700 dark:bg-base-900 dark:text-base-50';
	const slot =
		'absolute grid cursor-pointer place-items-center rounded-(--pe-radius) border border-dashed border-base-400 text-base-500 outline-offset-2 outline-accent-600 hover:border-accent-600 hover:text-accent-700 focus-visible:outline-2 dark:border-base-600 dark:text-base-400 dark:outline-accent-400 dark:hover:border-accent-400 dark:hover:text-accent-300';
</script>

<div
	bind:clientWidth={width}
	class="group/grid relative"
	style:--handle="{32 / ed.zoom}px"
	style:height="{rows * rowHeight + Math.max(0, rows - 1) * GAP}px"
>
	{#if width}
		{#each starters as cell, index (`${cell.x}-${cell.y}`)}
			<button
				type="button"
				data-free
				aria-label="Add here"
				class={slot}
				style={box(cell)}
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, cell, event.currentTarget);
				}}
				>{#if index === 0 && !cards.length}<Icon img={Plus} size={22 / ed.zoom} />{/if}</button
			>
		{/each}
		{#each free as cell (`${cell.x}-${cell.y}`)}
			<button
				type="button"
				data-free
				tabindex="-1"
				aria-label="Add here"
				class={[
					slot,
					'min-[0px]:rounded-[min(var(--pe-radius),12px)]',
					dragging || !cards.length
						? 'pointer-events-none opacity-50'
						: touch
							? 'opacity-50'
							: 'opacity-0 hover:opacity-100 focus-visible:opacity-100'
				]}
				style={box(cell)}
				onclick={(event) => {
					event.stopPropagation();
					onslot(section, cell, event.currentTarget);
				}}
				>{#if !dragging && cards.length}<Icon img={Plus} size={16 / ed.zoom} />{/if}</button
			>
		{/each}
	{/if}
	{#each cards as node (node.id)}
		{@const selected = ed.selected === node.id}
		{@const entry = ed.typeOf(node)}
		<div
			data-node={node.id}
			role="button"
			tabindex="0"
			aria-pressed={selected}
			aria-label={ed.nameOf(node)}
			class={[
				'group/card absolute rounded-(--pe-radius) outline-offset-2 outline-accent-600 select-none focus-visible:outline-2 dark:outline-accent-400',
				selected && 'outline-2',
				dragging === node.id
					? 'z-20 cursor-grabbing opacity-90'
					: 'transition-all duration-150 motion-reduce:transition-none',
				!touch && 'cursor-grab'
			]}
			style={box(cellOf(node, bp))}
			onpointerdown={(event) => gesture(event, node, 'move')}
			onclick={(event) => {
				event.stopPropagation();
				if (!dragging) ed.select(node.id);
			}}
			onkeydown={(event) => keys(event, node)}
		>
			{#if entry}<Card {ed} {node} {entry} {selected} {touch} />{:else}<CardBody {ed} {node} />{/if}
			{#if selected && !touch && !ed.settingsOpen}
				<button
					type="button"
					aria-label="Settings"
					data-settings-button
					class={[handle, '-top-3 -right-3 cursor-pointer']}
					onpointerdown={(event) => event.stopPropagation()}
					onclick={(event) => {
						event.stopPropagation();
						ed.settingsOpen = true;
					}}><Icon img={Ellipsis} size={15 / ed.zoom} /></button
				>
			{/if}
			{#if touch}
				{#if selected}
					<span
						data-handle="move"
						aria-hidden="true"
						class={[handle, '-top-3 -left-3']}
						onpointerdown={(event) => gesture(event, node, 'move')}
						><Icon img={Move} size={15 / ed.zoom} /></span
					>
				{/if}
			{:else}
				<span
					data-handle="resize"
					aria-hidden="true"
					class={[
						handle,
						'-right-3 -bottom-3 cursor-nwse-resize',
						!selected && 'hidden group-hover/card:grid'
					]}
					onpointerdown={(event) => gesture(event, node, 'resize')}
					><Icon img={MoveDiagonal2} size={15} /></span
				>
			{/if}
		</div>
	{/each}
</div>
