<script lang="ts" module>
	import type { StickerBookSpot } from './book.js';

	/** How `StickerBook` drives a page while it is being edited. Leave it out for a still page. */
	export type StickerPageController = {
		/** Index in `page.placements` of the selected sticker. */
		selected?: number;
		/** A gesture in progress: where the sticker is shown until it is committed, in wire units. */
		held?: {
			index: number;
			x: number;
			y: number;
			rotation: number;
			scale: number;
			/** Lifted off the paper and free to leave the page. */
			moving: boolean;
		};
		/** A sticker that was just stuck down. A new `nonce` presses it on once. */
		settled?: { index: number; nonce: number };
		onpress?: (spot: StickerBookSpot, event: PointerEvent) => void;
		onpick?: (spot: StickerBookSpot) => void;
		onkey?: (spot: StickerBookSpot, event: KeyboardEvent) => void;
		onhandle?: (kind: 'rotate' | 'scale', spot: StickerBookSpot, event: PointerEvent) => void;
		/** Makes the title editable. Receives the new text. */
		ontitle?: (text: string) => void;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Maximize2, RotateCw } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import Sticker from './Sticker.svelte';
	import {
		STICKER_BOOK_LIMITS,
		stickerBookArt,
		stickerBookSize,
		stickerBookSpots,
		type StickerBookItem,
		type StickerBookPage
	} from './book.js';
	import { paperGrain, paperTone } from './paper.js';

	let {
		page,
		stickers,
		number,
		side = 'single',
		light,
		preload = false,
		plain = false,
		oninspect,
		controller,
		actions,
		class: className
	}: {
		page: StickerBookPage;
		/** Verified copies with resolved media. Placements of anything else are not drawn. */
		stickers: readonly StickerBookItem[];
		/** The page's number, shown in its corner and in its label. */
		number?: number;
		/** Where the page sits in a book: which edge is bound and which corners are round. */
		side?: 'left' | 'right' | 'single';
		/** One light for every sticker on the page, both axes -1 to 1. */
		light?: { x: number; y: number };
		/** The page is not on show yet: its images load with low priority. */
		preload?: boolean;
		/** Show the artwork without its materials or curls, which costs nothing to draw. */
		plain?: boolean;
		/** A sticker was chosen on a still page. Without it, stickers with `href` are links. */
		oninspect?: (sticker: StickerBookItem) => void;
		controller?: StickerPageController;
		/** Shown in the page's bottom corner, for example a menu. */
		actions?: Snippet;
		class?: string;
	} = $props();

	const spots = $derived(stickerBookSpots(page, stickers));
	const selected = $derived(
		controller?.selected === undefined
			? undefined
			: spots.find((spot) => spot.index === controller.selected)
	);
	const title = $derived(typeof page?.title === 'string' ? page.title : '');
	const editing = $derived(!!controller?.onpress);

	function place(spot: StickerBookSpot) {
		const held = controller?.held?.index === spot.index ? controller.held : undefined;
		const { x, y, rotation } = held ?? spot.placement;
		const n = (value: unknown, fallback: number) =>
			typeof value === 'number' && Number.isFinite(value) ? value : fallback;
		const size = stickerBookSize(held ?? spot.placement, spot.item);
		return `left:${n(x, 5000) / 100}%;top:${n(y, 5000) / 100}%;width:${size * 100}%;--turn:${n(rotation, 0) / 10}deg;z-index:${held?.moving ? 500 : spot.rank + 1}`;
	}
	function label({ item }: StickerBookSpot) {
		return item.alt && item.alt !== item.name ? `${item.name}. ${item.alt}` : item.name;
	}
	// The raised shadow closes up as the sticker is pressed onto the paper. The sticker itself
	// is rolled down by its curl.
	function stick(node: HTMLElement, nonce: number) {
		let last = 0;
		function run(next: number) {
			if (!next || next === last) return;
			last = next;
			if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
			node.animate(
				[
					{
						transform: 'translateY(-0.12em)',
						filter: 'drop-shadow(0 .5em .45em rgb(0 0 0 / .3))'
					},
					{
						transform: 'translateY(0)',
						filter: 'drop-shadow(0 .03em .04em rgb(0 0 0 / .36))',
						offset: 0.8
					},
					{}
				],
				{ duration: 360, easing: 'cubic-bezier(.3,.7,.3,1)' }
			);
		}
		run(nonce);
		return { update: run };
	}
</script>

<section
	data-slot="sticker-page"
	data-side={side}
	data-holding={controller?.held?.moving ? '' : undefined}
	data-selected={controller?.selected === undefined ? undefined : ''}
	aria-label={number === undefined
		? title || 'Sticker page'
		: title
			? `Page ${number}: ${title}`
			: `Page ${number}`}
	class={['sticker-page text-base-800 dark:text-base-200', paperTone, className]}
>
	<canvas class="grain" aria-hidden="true" use:paperGrain></canvas>
	<div class="shade" aria-hidden="true"></div>
	{#if controller?.ontitle}
		<input
			class="title placeholder:text-base-400 dark:placeholder:text-base-500"
			type="text"
			aria-label={number === undefined ? 'Page title' : `Title of page ${number}`}
			placeholder="Untitled"
			autocomplete="off"
			spellcheck="false"
			maxlength={STICKER_BOOK_LIMITS.titleBytes}
			value={title}
			onkeydown={(event) => {
				if (event.key === 'Enter') event.currentTarget.blur();
				else if (event.key === 'Escape') {
					event.currentTarget.value = title;
					event.currentTarget.blur();
				}
				event.stopPropagation();
			}}
			onchange={(event) => {
				controller?.ontitle?.(event.currentTarget.value);
				event.currentTarget.value = title;
			}}
		/>
	{:else if title}
		<h3 class="title">{title}</h3>
	{/if}
	<div class="spots">
		{#each spots as spot (`${spot.index} ${spot.item.grant.uri} ${spot.item.grant.cid}`)}
			{@const lifted = controller?.held?.index === spot.index && controller.held.moving}
			{@const chosen = controller?.selected === spot.index}
			{@const look = stickerBookArt(spot.item, plain)}
			{#snippet art()}
				<span
					class="lift"
					use:stick={controller?.settled?.index === spot.index ? controller.settled.nonce : 0}
				>
					<Sticker
						src={look.src}
						fallbackSrc={look.fallbackSrc}
						alt=""
						material={look.material}
						booksky={look.booksky}
						{light}
						curl={plain ? false : spot.placement.peeling === true ? true : chosen ? 0.24 : false}
						settle={controller?.settled?.index === spot.index ? controller.settled.nonce : 0}
						loading="eager"
						fetchpriority={preload ? 'low' : undefined}
						class="size-full"
					/>
				</span>
			{/snippet}
			{#if editing}
				<button
					type="button"
					class="spot editing"
					class:lifted
					style={place(spot)}
					data-sticker-spot={spot.index}
					aria-label={label(spot)}
					aria-pressed={controller?.selected === spot.index}
					onpointerdown={(event) => controller?.onpress?.(spot, event)}
					onclick={(event) => {
						if (!event.detail) controller?.onpick?.(spot);
					}}
					oncontextmenu={(event) => event.preventDefault()}
					onkeydown={(event) => controller?.onkey?.(spot, event)}>{@render art()}</button
				>
			{:else if oninspect}
				<button
					type="button"
					class="spot"
					style={place(spot)}
					data-sticker-spot={spot.index}
					aria-label={label(spot)}
					onclick={() => oninspect(spot.item)}>{@render art()}</button
				>
			{:else if spot.item.href}
				<a
					class="spot"
					style={place(spot)}
					data-sticker-spot={spot.index}
					aria-label={label(spot)}
					href={spot.item.href}>{@render art()}</a
				>
			{:else}
				<span
					class="spot"
					style={place(spot)}
					data-sticker-spot={spot.index}
					role="img"
					aria-label={label(spot)}>{@render art()}</span
				>
			{/if}
		{/each}
	</div>
	{#if selected && !controller?.held?.moving}
		<div class="frame" style={place(selected)} data-sticker-frame>
			<span
				class="handle rotate bg-base-50 text-base-800 dark:bg-base-900 dark:text-base-100"
				aria-hidden="true"
				onpointerdown={(event) => controller?.onhandle?.('rotate', selected, event)}
				><Icon img={RotateCw} size={14} /></span
			>
			<span
				class="handle scale bg-base-50 text-base-800 dark:bg-base-900 dark:text-base-100"
				aria-hidden="true"
				onpointerdown={(event) => controller?.onhandle?.('scale', selected, event)}
				><Icon img={Maximize2} size={13} class="rotate-90" /></span
			>
		</div>
	{/if}
	{#if number !== undefined || actions}
		<footer class="foot text-base-500 dark:text-base-400">
			{#if number !== undefined}<span aria-hidden="true">{number}</span>{/if}
			{@render actions?.()}
		</footer>
	{/if}
</section>

<style>
	.sticker-page {
		--edge: 2.6cqw;
		--round: clamp(8px, 2.6cqw, 18px);
		position: relative;
		display: block;
		aspect-ratio: 6 / 7;
		width: 100%;
		container-type: inline-size;
		isolation: isolate;
		background: var(--paper);
		border-radius: var(--round);
		box-shadow:
			inset 0 0 0 1px rgb(0 0 0 / 0.05),
			inset 0 1px 0 rgb(255 255 255 / calc(0.35 * var(--paper-glare, 1)));
		user-select: none;
		-webkit-user-select: none;
	}
	.sticker-page[data-side='left'] {
		border-radius: var(--round) 3px 3px var(--round);
	}
	.sticker-page[data-side='right'] {
		border-radius: 3px var(--round) var(--round) 3px;
	}
	.grain,
	.shade,
	.spots {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: inherit;
	}
	.grain,
	.shade {
		pointer-events: none;
	}
	/* The sheet curves into the binding, with a faint ridge of light where it rises out of
	   it, and one soft light falls across it. In a book that
	   leans, `--book-lean-x` and `-y` (-1 to 1) brighten the page the light has moved to and
	   deepen the fold of the other. */
	.shade {
		--bind: to right;
		--pool: 32%;
		--fold: 0.13;
		--ridge: calc(0.06 * var(--paper-glare, 1));
		--lit: calc(0 - var(--book-lean-y, 0) * 0.25);
		background:
			linear-gradient(
				var(--bind),
				rgb(0 0 0 / var(--fold)),
				rgb(0 0 0 / calc(var(--fold) * 0.27)) 3.2%,
				rgb(255 255 255 / var(--ridge)) 8%,
				rgb(255 255 255 / calc(var(--ridge) * 0.3)) 14%,
				rgb(0 0 0 / calc(var(--fold) * 0.09)) 22%,
				transparent 34%
			),
			radial-gradient(
				120% 90% at calc(var(--pool) + var(--sticker-light-x, 0) * 22%)
					calc(18% + var(--sticker-light-y, 0) * 18%),
				rgb(255 255 255 / calc(0.1 * var(--paper-glare, 1))),
				transparent 62%
			),
			linear-gradient(
				rgb(255 255 255 / calc(max(0, var(--lit)) * 0.09 * var(--paper-glare, 1))),
				rgb(255 255 255 / calc(max(0, var(--lit)) * 0.09 * var(--paper-glare, 1)))
			),
			linear-gradient(
				rgb(0 0 0 / calc(max(0, 0 - var(--lit)) * 0.07)),
				rgb(0 0 0 / calc(max(0, 0 - var(--lit)) * 0.07))
			),
			linear-gradient(to bottom, transparent 82%, rgb(0 0 0 / 0.035));
	}
	/* One pool of light lies over both open pages, nearer the left one, and each sheet
	   slopes its own way into the fold. */
	.sticker-page[data-side='left'] .shade {
		--bind: to left;
		--pool: 74%;
		--ridge: calc((0.06 - var(--book-lean-x, 0) * 0.035) * var(--paper-glare, 1));
		--lit: calc(0.1 - var(--book-lean-x, 0) * 0.6 - var(--book-lean-y, 0) * 0.25);
		--fold: calc(0.13 + var(--book-lean-x, 0) * 0.05);
	}
	.sticker-page[data-side='right'] .shade {
		--pool: -26%;
		--ridge: calc((0.06 + var(--book-lean-x, 0) * 0.035) * var(--paper-glare, 1));
		--lit: calc(var(--book-lean-x, 0) * 0.6 - 0.1 - var(--book-lean-y, 0) * 0.25);
		--fold: calc(0.13 - var(--book-lean-x, 0) * 0.05);
	}
	/* A single page has no binding to curve into. */
	.sticker-page[data-side='single'] .shade {
		--fold: 0;
		--ridge: 0;
	}
	.spots {
		overflow: hidden;
		overflow: clip;
	}
	.spot,
	.frame {
		position: absolute;
		aspect-ratio: 1;
		/* A sticker in the hand moves, turns and grows by these four alone: no layout meanwhile. */
		transform: translate(calc(-50% + var(--drag-x, 0px)), calc(-50% + var(--drag-y, 0px)))
			rotate(calc(var(--turn, 0deg) + var(--twist, 0rad))) scale(var(--pinch, 1));
	}
	.spot {
		display: block;
		padding: 0;
		border: 0;
		background: none;
		border-radius: 12%;
		font-size: 4cqw;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
	}
	.spot.editing {
		cursor: grab;
		/* The finger moves the sticker, not the page, and a long press opens no image menu. */
		touch-action: none;
		-webkit-touch-callout: none;
	}
	.spot.editing :global(img) {
		-webkit-touch-callout: none;
		-webkit-user-drag: none;
	}
	.lift {
		transition:
			transform 150ms cubic-bezier(0.3, 0.7, 0.3, 1),
			filter 150ms;
	}
	.spot.lifted {
		cursor: grabbing;
		will-change: transform;
	}
	.spot.editing.lifted .lift {
		transform: scale(1.08) rotate(-1.5deg);
		filter: drop-shadow(0 0.55em 0.5em rgb(0 0 0 / 0.32));
	}
	/* A sticker in the hand or selected is shown whole, even over the fold or an edge. */
	.sticker-page[data-holding] .spots,
	.sticker-page[data-selected] .spots {
		overflow: visible;
	}
	@media (prefers-reduced-motion: reduce) {
		.lift {
			transition: none;
		}
	}
	.spot:focus-visible {
		outline: 2px solid var(--accent-500, currentColor);
		outline-offset: 2px;
	}
	.lift {
		display: block;
		width: 100%;
		height: 100%;
		filter: drop-shadow(0 0.05em 0.06em rgb(0 0 0 / 0.3));
	}
	/* The selected sticker shows it by lifting off the paper a little, corner first. The
	   frame only carries the handles, and those only where there is a pointer fine enough
	   to use them: on a phone two fingers do the same. */
	.frame {
		display: none;
		z-index: 400;
		pointer-events: none;
	}
	@media (hover: hover) and (pointer: fine) {
		.frame {
			display: block;
		}
	}
	.spot[aria-pressed='true'] .lift {
		transform: translateY(-0.05em) scale(1.025);
		filter: drop-shadow(0 0.3em 0.32em rgb(0 0 0 / 0.3));
	}
	.handle {
		position: absolute;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 999px;
		pointer-events: auto;
		touch-action: none;
		box-shadow:
			0 0 0 1px rgb(0 0 0 / 0.12),
			0 2px 5px rgb(0 0 0 / 0.22);
	}
	/* A larger hit area than the knob itself. */
	.handle::before {
		content: '';
		position: absolute;
		inset: -9px;
	}
	.handle.rotate {
		top: -17px;
		right: -17px;
		cursor: grab;
	}
	.handle.scale {
		right: -17px;
		bottom: -17px;
		cursor: nwse-resize;
	}
	.title {
		position: absolute;
		top: 4.2cqw;
		left: 7cqw;
		right: 7cqw;
		z-index: 0;
		margin: 0;
		padding: 0.2em 0;
		border: 0;
		border-radius: 4px;
		background: none;
		color: inherit;
		font: inherit;
		font-size: clamp(0.8125rem, 4.1cqw, 1.375rem);
		font-weight: 600;
		line-height: 1.2;
		letter-spacing: -0.01em;
		text-align: center;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		user-select: text;
		-webkit-user-select: text;
	}
	input.title {
		width: auto;
		box-shadow: none;
	}
	input.title:hover {
		background: rgb(127 127 127 / 0.08);
	}
	input.title:focus-visible {
		outline: 2px solid var(--accent-500, currentColor);
		outline-offset: 1px;
		background: rgb(127 127 127 / 0.08);
	}
	.spots {
		z-index: 1;
		pointer-events: none;
	}
	.spot {
		pointer-events: auto;
	}
	.foot {
		position: absolute;
		z-index: 2;
		bottom: 1.2cqw;
		left: 3.5cqw;
		right: 3.5cqw;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		min-height: 2rem;
		font-size: clamp(0.6875rem, 2.6cqw, 0.8125rem);
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
	.foot > :global(*) {
		pointer-events: auto;
	}
	.sticker-page[data-side='left'] .foot {
		flex-direction: row-reverse;
	}
</style>
