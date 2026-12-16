<script lang="ts">
	import { Image, Upload, X } from '@sketchyicons/svelte';
	import { Button, Icon, Modal, InsetImage } from '../../index.js';
	import Avatar from 'svelte-boring-avatars';
	import ThumbnailPresets from '../ThumbnailPresets.svelte';
	import { designs, hashSeed, resolveAccentColor } from '../thumbnails/designs.js';
	import { coverPreset, type EventCover } from './values.js';

	let {
		rkey,
		name,
		dateStr,
		accent,
		cover,
		existingPreview,
		onchange
	}: {
		rkey: string;
		name: string;
		dateStr: string;
		accent: string;
		cover: EventCover;
		/** Where the cover the event already has loads from, or null when it can't be shown. */
		existingPreview: string | null;
		/** The host picked an image or a preset, or took the cover away. */
		onchange: (cover: EventCover) => void;
	} = $props();

	let fileInput: HTMLInputElement | undefined = $state();
	let presetPreviewCanvas: HTMLCanvasElement | undefined = $state();
	let showModal = $state(false);
	let isDragOver = $state(false);

	const seed = $derived(hashSeed(rkey));
	let selectedPreset = $derived(coverPreset(cover));

	// A picked image shows from an object URL, which is let go once another cover takes its place
	// or the editor closes.
	let pickedFile = $derived(cover.kind === 'file' ? cover.file : null);
	let picked = $state.raw<{ file: File; url: string } | null>(null);
	$effect.pre(() => {
		const file = pickedFile;
		if (!file) return;
		const url = URL.createObjectURL(file);
		picked = { file, url };
		return () => URL.revokeObjectURL(url);
	});
	let thumbnailPreview = $derived(
		pickedFile
			? picked?.file === pickedFile
				? picked.url
				: null
			: cover.kind === 'existing'
				? existingPreview
				: null
	);

	function setThumbnail(file: File) {
		onchange({ kind: 'file', file });
	}

	function onFileChange(e: Event) {
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		setThumbnail(file);
		showModal = false;
	}

	function onDragOver(e: DragEvent) {
		e.preventDefault();
		isDragOver = true;
	}

	function onDragLeave(e: DragEvent) {
		e.preventDefault();
		isDragOver = false;
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		isDragOver = false;
		const file = e.dataTransfer?.files?.[0];
		if (file?.type.startsWith('image/')) {
			setThumbnail(file);
		}
	}

	function removeThumbnail() {
		onchange({ kind: 'none' });
		if (fileInput) fileInput.value = '';
	}

	// Render preset preview canvas whenever the selection, name, date, or accent changes.
	$effect(() => {
		if (selectedPreset && presetPreviewCanvas && designs[selectedPreset]) {
			const ctx = presetPreviewCanvas.getContext('2d');
			if (!ctx) return;
			presetPreviewCanvas.width = 800;
			presetPreviewCanvas.height = 800;
			designs[selectedPreset](
				ctx,
				800,
				800,
				name || 'Event',
				dateStr,
				seed,
				resolveAccentColor(accent)
			);
		}
	});
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="order-1 max-w-sm md:order-0 md:col-start-1 md:max-w-none"
	ondragover={onDragOver}
	ondragleave={onDragLeave}
	ondrop={onDrop}
>
	<input
		bind:this={fileInput}
		type="file"
		accept="image/*"
		onchange={onFileChange}
		class="hidden"
	/>
	<div class="group relative">
		{#if thumbnailPreview}
			<InsetImage src={thumbnailPreview} alt="Thumbnail preview" class="w-full rounded-panel" />
		{:else if selectedPreset && designs[selectedPreset]}
			<div
				class="aspect-square w-full overflow-hidden rounded-2xl border border-base-200 dark:border-base-800"
			>
				<canvas bind:this={presetPreviewCanvas} class="h-full w-full"></canvas>
			</div>
		{:else}
			<div
				class="aspect-square w-full overflow-hidden rounded-2xl bg-base-100 dark:bg-base-900 [&>svg]:h-full [&>svg]:w-full"
			>
				<Avatar
					size={400}
					name={rkey}
					variant="marble"
					colors={['#92A1C6', '#146A7C', '#F0AB3D', '#C271B4', '#C20D90']}
					square
				/>
			</div>
		{/if}
		<button
			type="button"
			onclick={() => (showModal = true)}
			class="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-black/0 text-white/0 transition-colors group-hover:bg-black/40 group-hover:text-white/90 {isDragOver
				? 'bg-black/40 text-white/90'
				: ''}"
		>
			<Icon img={Image} size={24} />
			<span class="text-sm font-medium">Change thumbnail</span>
		</button>
		{#if thumbnailPreview || selectedPreset}
			<Button
				variant="ghost"
				size="icon"
				aria-label="Remove thumbnail"
				onclick={removeThumbnail}
				class="absolute top-2 right-2 bg-base-900/70 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-600 focus-visible:opacity-100"
			>
				<Icon img={X} size={14} />
			</Button>
		{/if}
	</div>
</div>

<Modal bind:open={showModal} title="Choose thumbnail">
	<div class="mt-4 flex max-h-[70vh] flex-col gap-6 overflow-y-auto">
		<Button variant="secondary" class="w-full" onclick={() => fileInput?.click()}>
			<Icon img={Upload} size={16} />
			Upload own thumbnail
		</Button>
		<ThumbnailPresets
			{name}
			{dateStr}
			{accent}
			{seed}
			bind:selected={
				() => selectedPreset,
				(preset) => {
					if (preset) onchange({ kind: 'preset', preset });
				}
			}
			onselect={() => (showModal = false)}
		/>
	</div>
</Modal>
