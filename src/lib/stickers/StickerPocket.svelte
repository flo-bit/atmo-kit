<script lang="ts">
	import Sticker from './Sticker.svelte';
	import {
		sameStickerRef,
		stickerBookArt,
		type StickerBookItem,
		type StickerBookRef
	} from './book.js';
	import { paperGrain } from './paper.js';

	let {
		stickers,
		editable = false,
		favorites,
		light,
		target,
		size,
		ondrop,
		onpick,
		onstar,
		shortcuts,
		starrable = true,
		label = 'Pocket',
		ref = $bindable(),
		class: className
	}: {
		/** The loose stickers, in order. `stickerBookPocket` works them out from a book. */
		stickers: readonly StickerBookItem[];
		/** Stickers can be peeled out and dropped on `target`. */
		editable?: boolean;
		/** Marked with a small filled star. */
		favorites?: readonly StickerBookRef[];
		/**
		 * A star on a sticker was chosen. With this, every sticker has a star button: filled for
		 * favorites, hollow and shown on hover, focus or touch screens for the rest.
		 */
		onstar?: (sticker: StickerBookItem) => void;
		/** Stickers listed here are on a page already: they are not lifted, only chosen. */
		shortcuts?: readonly StickerBookRef[];
		/** Whether another favorite can be added. Hollow stars are disabled otherwise. */
		starrable?: boolean;
		/** One light for every sticker, both axes -1 to 1. */
		light?: { x: number; y: number };
		/** Where a peeled sticker can be stuck. */
		target?: () => Element | null | undefined;
		/** Side of the square a sticker lands in, in CSS pixels, so it grows to fit while carried. */
		size?: (sticker: StickerBookItem) => number;
		/** A sticker was released over the target. `point` is its centre in viewport pixels. */
		ondrop?: (sticker: StickerBookItem, point: { x: number; y: number }) => void;
		/** A sticker was chosen by click, tap or keyboard. Without it, stickers with `href` are links. */
		onpick?: (sticker: StickerBookItem) => void;
		label?: string;
		/** The pocket element, for example as a drop target of your own. */
		ref?: HTMLElement;
		class?: string;
	} = $props();

	// Stickers that can be lifted own their touches, so a drag up or across to the page is
	// never taken for a scroll. A sideways drag still scrolls the row, done here by hand.
	function sideways(node: HTMLElement, enabled: boolean) {
		let on = enabled,
			glide = 0,
			skipClick = 0;
		function down(event: PointerEvent) {
			cancelAnimationFrame(glide);
			if (!on || event.pointerType !== 'touch' || !event.isPrimary) return;
			// Only stickers that can be lifted block the browser's own scrolling.
			if (!(event.target as Element).closest('[data-sticker-pocket-item].liftable')) return;
			const startX = event.clientX,
				startY = event.clientY,
				from = node.scrollLeft,
				done = new AbortController();
			let scrolling = false,
				lastX = startX,
				lastT = event.timeStamp,
				speed = 0;
			window.addEventListener(
				'pointermove',
				(next) => {
					if (next.pointerId !== event.pointerId) return;
					if (!scrolling) {
						// The sticker was lifted instead, or the finger has not chosen a direction.
						if (node.querySelector('[data-peeling]')) return done.abort();
						const dx = next.clientX - startX,
							dy = next.clientY - startY;
						if (Math.hypot(dx, dy) < 8) return;
						if (-dy > 0.4 * Math.abs(dx)) return done.abort();
						scrolling = true;
					}
					if (next.timeStamp > lastT)
						speed = 0.7 * speed + (0.3 * (next.clientX - lastX)) / (next.timeStamp - lastT);
					lastX = next.clientX;
					lastT = next.timeStamp;
					node.scrollLeft = from - (next.clientX - startX);
				},
				{ signal: done.signal }
			);
			const end = (next: PointerEvent) => {
				if (next.pointerId !== event.pointerId) return;
				done.abort();
				if (!scrolling) return;
				skipClick = performance.now() + 400;
				if (next.type !== 'pointerup' || next.timeStamp - lastT > 80) return;
				if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
				// Coast to a stop.
				let velocity = speed * 16,
					last = performance.now();
				const coast = (now: number) => {
					const frames = (now - last) / 16;
					last = now;
					node.scrollLeft -= velocity * frames;
					velocity *= 0.94 ** frames;
					if (Math.abs(velocity) > 0.4) glide = requestAnimationFrame(coast);
				};
				glide = requestAnimationFrame(coast);
			};
			window.addEventListener('pointerup', end, { signal: done.signal });
			window.addEventListener('pointercancel', end, { signal: done.signal });
		}
		// The tap that ends a scroll is not a choice of the sticker under it.
		function click(event: MouseEvent) {
			if (performance.now() < skipClick) {
				event.preventDefault();
				event.stopPropagation();
			}
		}
		node.addEventListener('pointerdown', down);
		node.addEventListener('click', click, true);
		return {
			update(next: boolean) {
				on = next;
			},
			destroy() {
				cancelAnimationFrame(glide);
				node.removeEventListener('pointerdown', down);
				node.removeEventListener('click', click, true);
			}
		};
	}

	const name = (item: StickerBookItem) =>
		item.alt && item.alt !== item.name ? `${item.name}. ${item.alt}` : item.name;
</script>

{#snippet mark(filled: boolean)}
	<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
		<path
			d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.7 9.4l6.5-.8z"
			fill={filled ? 'currentColor' : 'none'}
			stroke="currentColor"
			stroke-width="2"
			stroke-linejoin="round"
		/>
	</svg>
{/snippet}

<section
	bind:this={ref}
	data-slot="sticker-pocket"
	aria-label={label}
	class={[
		'sticker-pocket text-base-600 [--paper:color-mix(in_srgb,var(--base-100)_70%,var(--base-200))] dark:text-base-400 dark:[--paper:color-mix(in_srgb,var(--base-900)_70%,var(--base-800))]',
		className
	]}
>
	<canvas class="grain" aria-hidden="true" use:paperGrain></canvas>
	{#if stickers.length}
		<ul class="row" use:sideways={editable && !!target}>
			{#each stickers as item (`${item.grant.uri} ${item.grant.cid}`)}
				{@const favorite = favorites?.some((ref) => sameStickerRef(ref, item.grant))}
				{@const shortcut = shortcuts?.some((ref) => sameStickerRef(ref, item.grant))}
				{@const liftable = editable && !!target && !shortcut}
				{@const look = stickerBookArt(item)}
				{#snippet art()}
					<Sticker
						src={look.src}
						fallbackSrc={look.fallbackSrc}
						alt=""
						material={look.material}
						booksky={look.booksky}
						{light}
						peel={liftable
							? {
									target,
									touch: 'up',
									place: { size: size ? () => size(item) : undefined },
									ondrop: (point) => ondrop?.(item, point)
								}
							: false}
						loading="eager"
						class="size-full"
					/>
					{#if favorite && !onstar}<span class="star text-accent-600 dark:text-accent-400"
							>{@render mark(true)}</span
						>{/if}
				{/snippet}
				<li class:shortcut>
					{#if onpick}
						<button
							type="button"
							class="item"
							class:liftable
							data-sticker-pocket-item
							aria-label={`${name(item)}${favorite ? '. Favorite' : ''}${shortcut ? '. On a page' : ''}`}
							oncontextmenu={(event) => {
								if (editable) event.preventDefault();
							}}
							onclick={() => onpick(item)}>{@render art()}</button
						>
						{#if onstar}
							<button
								type="button"
								class="star toggle text-accent-600 dark:text-accent-400"
								class:on={favorite}
								data-sticker-star
								aria-label={`${favorite ? 'Remove from favorites' : 'Add to favorites'}: ${item.name}`}
								aria-pressed={!!favorite}
								aria-disabled={!favorite && !starrable}
								onclick={() => {
									if (favorite || starrable) onstar(item);
								}}>{@render mark(!!favorite)}</button
							>
						{/if}
					{:else if item.href}
						<a class="item" data-sticker-pocket-item aria-label={name(item)} href={item.href}
							>{@render art()}</a
						>
					{:else}
						<span class="item" data-sticker-pocket-item role="img" aria-label={name(item)}
							>{@render art()}</span
						>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{editable ? 'Drop a sticker here to take it off the page' : 'Empty'}</p>
	{/if}
	<div class="lip" aria-hidden="true"></div>
</section>

<style>
	.sticker-pocket {
		position: relative;
		isolation: isolate;
		min-width: 0;
		border-radius: 14px;
		background: var(--paper);
		box-shadow:
			inset 0 0 0 1px rgb(0 0 0 / 0.06),
			inset 0 7px 9px -6px rgb(0 0 0 / 0.28);
		transition: box-shadow 160ms;
		user-select: none;
		-webkit-user-select: none;
	}
	.sticker-pocket:global([data-sticker-over]) {
		box-shadow:
			inset 0 0 0 2px var(--accent-500, currentColor),
			inset 0 7px 9px -6px rgb(0 0 0 / 0.28);
	}
	.grain,
	.lip {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		pointer-events: none;
	}
	.grain {
		z-index: -1;
	}
	/* The front of the pocket: a stitched paper edge the stickers sit behind. */
	.lip {
		top: auto;
		height: 30%;
		border-radius: 0 0 14px 14px;
		background: linear-gradient(to bottom, transparent, rgb(0 0 0 / 0.045));
		border-top: 1px dashed rgb(127 127 127 / 0.32);
	}
	.row {
		display: flex;
		gap: 0.375rem;
		margin: 0;
		padding: 0.625rem 0.75rem;
		list-style: none;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.row::-webkit-scrollbar {
		display: none;
	}
	li {
		position: relative;
		flex: none;
	}
	/* A favorite that is stuck on a page: a way back to it, not a second copy. */
	li.shortcut .item {
		opacity: 0.7;
	}
	.item {
		position: relative;
		display: block;
		width: var(--sticker-pocket-size, 4rem);
		height: var(--sticker-pocket-size, 4rem);
		padding: 0;
		border: 0;
		border-radius: 12px;
		background: none;
		filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.3));
		-webkit-tap-highlight-color: transparent;
	}
	button.item {
		cursor: pointer;
	}
	.item.liftable {
		cursor: grab;
		touch-action: none;
		-webkit-touch-callout: none;
	}
	.item.liftable :global(img) {
		-webkit-touch-callout: none;
		-webkit-user-drag: none;
	}
	.item:focus-visible {
		outline: 2px solid var(--accent-500, currentColor);
		outline-offset: 1px;
	}
	.star {
		position: absolute;
		top: -1px;
		right: -1px;
		pointer-events: none;
	}
	/* The star is its own small button beside the sticker, so a tap on it neither lifts nor
	   places anything. Its hit area is larger than the drawing. */
	.star.toggle {
		top: -5px;
		right: -7px;
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: none;
		cursor: pointer;
		pointer-events: auto;
		touch-action: manipulation;
		opacity: 0;
		transition: opacity 120ms;
		-webkit-tap-highlight-color: transparent;
	}
	.star.toggle.on,
	li:hover .star.toggle,
	.star.toggle:focus-visible,
	.item:focus-visible + .star.toggle {
		opacity: 1;
	}
	.star.toggle[aria-disabled='true'] {
		cursor: default;
		filter: grayscale(1);
	}
	li:hover .star.toggle[aria-disabled='true'] {
		opacity: 0.35;
	}
	.star.toggle:focus-visible {
		outline: 2px solid var(--accent-500, currentColor);
		outline-offset: -3px;
	}
	/* Nothing hovers on a touch screen: keep the hollow stars faintly there to tap. */
	@media (hover: none) {
		.star.toggle:not(.on) {
			opacity: 0.45;
		}
		.star.toggle[aria-disabled='true'] {
			opacity: 0.2;
		}
	}
	.empty {
		margin: 0;
		display: grid;
		place-items: center;
		min-height: calc(var(--sticker-pocket-size, 4rem) + 1.25rem);
		padding: 0 1rem;
		font-size: 0.8125rem;
		text-align: center;
	}
	@media (prefers-reduced-motion: reduce) {
		.sticker-pocket {
			transition: none;
		}
	}
</style>
