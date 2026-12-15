<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { StickerMaterial } from './data.js';
	import { laminateSticker, type StickerLaminateOptions } from './laminate.js';
	import { curlSticker, type StickerCurlOptions } from './curl.js';
	import { peelSticker, type StickerPeelOptions } from './peel.js';
	import type { StickerRegion } from './surface.js';
	import type { BookskyLook } from './booksky.js';
	import { createBookskySurface } from './booksky-surface.js';

	let {
		src,
		fallbackSrc,
		alt = '',
		material = 'Matte',
		regions,
		tilt = false,
		sway = false,
		peel = false,
		animated = false,
		light,
		curl = false,
		settle,
		loading = 'lazy',
		fetchpriority,
		booksky,
		class: className,
		fallback,
		onerror
	}: {
		/** A URL the app has already resolved and trusts. It may be cross-origin. */
		src: string;
		/**
		 * Another trusted URL for the same artwork, tried once if `src` fails to load, for example
		 * your own origin behind a CDN. `fallback` and `onerror` follow only when both have failed.
		 */
		fallbackSrc?: string;
		alt?: string;
		/** Unknown names render as Matte. */
		material?: StickerMaterial;
		/** Ordered spot materials. Pass a new array to change them. */
		regions?: readonly StickerRegion[];
		/** Turn toward the pointer. `'page'` follows the mouse anywhere on the page. */
		tilt?: boolean | 'page';
		/** With tilt, turn once slowly after a few idle seconds. */
		sway?: boolean;
		/** Let the viewer peel the sticker up. Pass options for a drop target. */
		peel?: boolean | StickerPeelOptions;
		/** The image is animated: it plays uncoated unless the viewer prefers reduced motion. */
		animated?: boolean;
		/** A fixed light, both axes -1 to 1, instead of the pointer. Stickers given the same one share it. */
		light?: { x: number; y: number };
		/** Draw the sticker with one corner lifted off the page. A number sets how far, 0 to 1. */
		curl?: boolean | number;
		/** Change this number to press the sticker down onto the page once. */
		settle?: number;
		loading?: 'lazy' | 'eager';
		/** A hint for how soon the image is needed, for example `'low'` for one that is preloaded. */
		fetchpriority?: 'high' | 'low' | 'auto';
		/**
		 * Draw a Booksky design live from its clean `image` (URLs tried in order, for example a
		 * CDN, then your own) with `look` from `readBookskyLook`. `src` and `fallbackSrc` are then
		 * the design's finished preview: shown until the live frame is painted, and for good if
		 * no clean image loads. `material` and `regions` are ignored.
		 */
		booksky?: { look: BookskyLook; image: string | readonly string[] };
		/** Sizes the sticker, for example `size-32`. Artwork is contained and centred. */
		class?: string;
		/** Shown when the image fails to load. */
		fallback?: Snippet;
		onerror?: () => void;
	} = $props();

	// Which URLs have failed. A new `src` or `fallbackSrc` starts over; nothing is retried.
	let failed = $state<string>(),
		failedFallback = $state<string>();
	const spare = $derived(fallbackSrc && fallbackSrc !== src ? fallbackSrc : undefined);
	const shown = $derived(failed === src && spare ? spare : src);
	const broken = $derived(failed === src && (!spare || failedFallback === spare));

	// The clean images of a Booksky design, tried in order. A new list starts over.
	const images = $derived(
		!booksky ? [] : typeof booksky.image === 'string' ? [booksky.image] : [...booksky.image]
	);
	let imageFailed = $state<string[]>([]);
	const clean = $derived(images.find((url) => url && !imageFailed.includes(url)));
	const look = $derived(clean ? booksky?.look : undefined);
	let preview = $state<HTMLImageElement>(),
		backed = $state(false);

	type Coat = StickerLaminateOptions & { look?: BookskyLook; backing?: HTMLImageElement };
	function laminate(node: HTMLImageElement, initial: Coat) {
		let key = '',
			surface: StickerLaminateOptions['surface'];
		// The surface is drawn again only when the look or its backing change, not the light.
		const settings = ({ look, backing: next, ...options }: Coat): StickerLaminateOptions => {
			// A preview that loads another URL is another backing.
			const id = look ? `${JSON.stringify(look)} ${next?.currentSrc ?? ''}` : '';
			if (id !== key) {
				key = id;
				const fixed = look,
					behind = next;
				surface = fixed
					? (target, ratio) => createBookskySurface(target, node, fixed, { ratio, backing: behind })
					: undefined;
			}
			return surface ? { ...options, material: undefined, regions: undefined, surface } : options;
		};
		const layer = laminateSticker(node, settings(initial));
		return { update: (next: Coat) => layer.update(settings(next)), destroy: layer.destroy };
	}
	function curled(node: HTMLElement, options: StickerCurlOptions) {
		return curlSticker(node, options);
	}
	function peelable(node: HTMLElement, options: StickerPeelOptions) {
		return peelSticker(node, options);
	}
</script>

{#if broken}
	{@render fallback?.()}
{:else}
	<span
		data-slot="sticker"
		class={['sticker', className]}
		class:peel={!!peel}
		use:peelable={peel === true ? {} : peel || { disabled: true }}
		use:curled={{
			disabled: !curl,
			amount: typeof curl === 'number' ? curl : undefined,
			settle,
			key: [shown, material, regions, animated, look && clean]
		}}
	>
		{#if look}
			<!-- Only feeds the canvas, which is drawn right after it. The preview shows until then. -->
			<img
				class="clean"
				src={clean}
				alt=""
				aria-hidden="true"
				{loading}
				{fetchpriority}
				draggable="false"
				referrerpolicy="no-referrer"
				use:laminate={{
					tilt,
					sway,
					light,
					look,
					backing: backed && preview ? preview : undefined
				}}
				onerror={() => (imageFailed = [...imageFailed, clean!])}
			/>
		{/if}
		<img
			bind:this={preview}
			class={{ preview: !!look }}
			src={shown}
			{alt}
			{loading}
			{fetchpriority}
			draggable="false"
			referrerpolicy="no-referrer"
			use:laminate={look ? {} : { material, regions, tilt, sway, animated, light }}
			onload={() => (backed = true)}
			onerror={() => {
				backed = false;
				const first = shown === src;
				if (first) failed = src;
				else failedFallback = shown;
				// Report once, when nothing is left to try.
				if (!first || !spare) onerror?.();
			}}
		/>
	</span>
{/if}

<style>
	.sticker {
		display: inline-grid;
		max-width: 100%;
		vertical-align: middle;
	}
	.peel {
		cursor: grab;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.sticker > :global(*) {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		object-fit: contain;
	}
	/* Exactly one picture is visible: the preview until the live frame is painted. */
	.clean {
		opacity: 0;
		pointer-events: none;
	}
	.sticker > :global([data-sticker-layer][data-painted] ~ .preview),
	.sticker > :global([data-sticker-curl] ~ .preview),
	.sticker > :global(.preview:has(~ [data-sticker-curl])) {
		opacity: 0;
	}
</style>
