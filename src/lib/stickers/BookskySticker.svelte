<script lang="ts">
	import { untrack } from 'svelte';
	import type { BookskyLook } from './booksky.js';
	import { createBookskySurface } from './booksky-surface.js';
	import { laminateSticker } from './laminate.js';

	let {
		preview,
		image,
		look,
		alt = '',
		interactive = 'hover',
		tilt = true,
		sway = false,
		loading = 'lazy',
		class: className
	}: {
		/**
		 * The design's finished `preview`: a URL you trust, or several to try in order (a CDN,
		 * then your own). Always shown first, and whenever the design cannot be drawn.
		 */
		preview: string | readonly string[];
		/**
		 * The design's clean top-level `image`, before any finish or edge. Never the preview:
		 * it would be coated twice. Requested only once the sticker is interacted with.
		 */
		image?: string | readonly string[];
		/** From `readBookskyLook`. Without one the preview stays. */
		look?: BookskyLook;
		alt?: string;
		/**
		 * `'hover'`: catch the light while hovered, focused or touched, including through a
		 * surrounding link or button, and return to the preview after. `'always'`: as soon as
		 * the clean image has loaded. `false`: the preview only.
		 */
		interactive?: 'hover' | 'always' | false;
		/** Turn toward the pointer. `'page'` follows the mouse anywhere on the page. */
		tilt?: boolean | 'page';
		/** With tilt, turn once slowly after a few idle seconds. */
		sway?: boolean;
		loading?: 'lazy' | 'eager';
		/** Sizes the sticker, for example `size-32`. */
		class?: string;
	} = $props();

	const list = (value?: string | readonly string[]) =>
		value === undefined ? [] : typeof value === 'string' ? [value] : value;
	const previews = $derived(list(preview)),
		images = $derived(list(image));
	let previewTry = $state(0),
		imageTry = $state(0),
		wanted = $state(false),
		painted = $state(false),
		root = $state<HTMLElement>(),
		shown = $state<HTMLImageElement>(),
		backed = $state(false);
	const clean = $derived(look && interactive ? images[imageTry] : undefined);
	const live = $derived(!!clean && (interactive === 'always' || wanted));

	$effect(() => {
		void [previews.join(' '), images.join(' ')];
		previewTry = imageTry = 0;
	});

	// A sticker inside a link or button answers to the whole control, so keyboard focus counts.
	$effect(() => {
		if (!root || interactive !== 'hover' || !clean) {
			wanted = false;
			return;
		}
		const host = root.closest<HTMLElement>('a, button, [tabindex]') ?? root;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const enter = () => {
			clearTimeout(timer);
			wanted = true;
		};
		const leave = () => {
			clearTimeout(timer);
			// Let the light settle, then give the canvas back.
			timer = setTimeout(() => {
				if (!host.matches(':hover, :focus-visible')) wanted = false;
			}, 700);
		};
		const events = [
			['pointerenter', enter],
			['pointerdown', enter],
			['focusin', enter],
			['pointerleave', leave],
			['pointercancel', leave],
			['pointerup', leave],
			['focusout', leave]
		] as const;
		for (const [name, handler] of events) host.addEventListener(name, handler);
		return () => {
			clearTimeout(timer);
			for (const [name, handler] of events) host.removeEventListener(name, handler);
		};
	});

	type Coat = {
		look: BookskyLook;
		tilt: boolean | 'page';
		sway: boolean;
		backing?: HTMLImageElement;
	};
	function coat(node: HTMLImageElement, options: Coat) {
		let first = true;
		const settings = (next: typeof options) => {
			const surface = (target: HTMLCanvasElement, ratio: number) =>
				createBookskySurface(target, node, next.look, { ratio, backing: next.backing });
			return {
				tilt: next.tilt,
				sway: next.sway,
				surface,
				onpaint(on: boolean) {
					painted = on;
					// Without a pointer over it (keyboard focus, a tap) show that it is alive.
					if (
						on &&
						first &&
						untrack(() => interactive) === 'hover' &&
						!node.parentElement?.matches(':hover')
					)
						layer.catchLight();
					if (on) first = false;
				}
			};
		};
		const layer = laminateSticker(node, settings(options));
		return {
			update: (next: typeof options) => layer.update(settings(next)),
			destroy() {
				layer.destroy();
				painted = false;
			}
		};
	}
</script>

<span
	bind:this={root}
	data-slot="booksky-sticker"
	data-painted={painted ? '' : undefined}
	class={['sticker', className]}
>
	<img
		bind:this={shown}
		class="preview"
		src={previews[previewTry]}
		onload={() => (backed = true)}
		{alt}
		{loading}
		draggable="false"
		referrerpolicy="no-referrer"
		onerror={() => {
			backed = false;
			if (previewTry < previews.length - 1) previewTry++;
		}}
	/>
	{#if live && look}
		{#key clean}
			<img
				class="clean"
				src={clean}
				alt=""
				aria-hidden="true"
				draggable="false"
				referrerpolicy="no-referrer"
				use:coat={{ look, tilt, sway, backing: backed ? shown : undefined }}
				onerror={() => imageTry++}
			/>
		{/key}
	{/if}
</span>

<style>
	.sticker {
		display: inline-grid;
		max-width: 100%;
		vertical-align: middle;
	}
	.sticker > :global(*) {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		object-fit: contain;
	}
	/* The clean image only feeds the canvas. Exactly one picture is ever visible. */
	.clean {
		opacity: 0;
		pointer-events: none;
	}
	.sticker[data-painted] > .preview {
		opacity: 0;
	}
	/* Soften the hand-over: the live textures are close to the preview, not identical. */
	@media (prefers-reduced-motion: no-preference) {
		.preview {
			transition: opacity 140ms;
		}
		.sticker > :global([data-sticker-layer][data-painted]) {
			animation: booksky-sticker-in 140ms;
		}
	}
	@keyframes -global-booksky-sticker-in {
		from {
			opacity: 0;
		}
	}
</style>
