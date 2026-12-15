<script lang="ts">
	import { stickerMaterials, type StickerMaterial } from './data.js';
	import { renderSticker, type StickerArtwork } from './surface.js';

	let {
		value = $bindable('Matte'),
		source,
		materials = stickerMaterials,
		label = 'Material',
		onchange
	}: {
		value?: StickerMaterial;
		/** Artwork for the swatches: a trusted URL, or an image or canvas you already have. */
		source?: string | StickerArtwork;
		/** The choices, in order. Defaults to every material. */
		materials?: readonly StickerMaterial[];
		label?: string;
		onchange?: (value: StickerMaterial) => void;
	} = $props();

	let loaded = $state.raw<StickerArtwork>();
	$effect(() => {
		if (typeof source !== 'string') return;
		const image = new Image();
		image.referrerPolicy = 'no-referrer';
		image.onload = () => (loaded = image);
		image.src = source;
		return () => {
			image.onload = null;
			loaded = undefined;
		};
	});
	const artwork = $derived(typeof source === 'string' ? loaded : source);

	function sample(canvas: HTMLCanvasElement, material: StickerMaterial) {
		const button = canvas.parentElement!;
		$effect(() => {
			const image = artwork;
			canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
			if (!image) return;
			let paint: ReturnType<typeof renderSticker>;
			const draw = () => {
				paint = renderSticker(canvas, image, material, {
					ratio: canvas.width / (canvas.clientWidth || 36)
				});
			};
			let frame = requestAnimationFrame(draw);
			function sweep() {
				if (!paint || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
				const start = performance.now();
				cancelAnimationFrame(frame);
				function turn(now: number) {
					const phase = Math.min(1, (now - start) / 650);
					const amount = Math.sin(phase * Math.PI) ** 2;
					paint?.(-0.08 + 0.39 * amount, 0.15 * amount);
					if (phase < 1) frame = requestAnimationFrame(turn);
				}
				frame = requestAnimationFrame(turn);
			}
			const element = image instanceof HTMLImageElement ? image : undefined;
			element?.addEventListener('load', draw);
			button.addEventListener('pointerenter', sweep);
			button.addEventListener('focus', sweep);
			return () => {
				cancelAnimationFrame(frame);
				element?.removeEventListener('load', draw);
				button.removeEventListener('pointerenter', sweep);
				button.removeEventListener('focus', sweep);
			};
		});
	}
</script>

<div
	data-slot="sticker-material-picker"
	role="group"
	aria-label={label}
	class="grid min-w-0 grid-cols-4 gap-1"
>
	{#each materials as material (material)}
		<button
			type="button"
			aria-pressed={value === material}
			class="grid min-h-11 min-w-0 cursor-pointer place-items-center gap-0.5 rounded-ui px-0.5 py-1.5 text-xs leading-tight font-medium text-base-700 transition-colors duration-(--atmo-duration) hover:bg-base-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-700 aria-pressed:bg-accent-500/10 aria-pressed:text-accent-700 aria-pressed:inset-ring-2 aria-pressed:inset-ring-current motion-reduce:transition-none dark:text-base-300 dark:hover:bg-base-800 dark:focus-visible:outline-accent-300 dark:aria-pressed:text-accent-300"
			onclick={() => {
				value = material;
				onchange?.(material);
			}}
		>
			<canvas
				aria-hidden="true"
				width="96"
				height="96"
				class="size-9 drop-shadow-sm"
				use:sample={material}
			></canvas>{material}
		</button>
	{/each}
</div>
