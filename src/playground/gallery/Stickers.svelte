<script lang="ts">
	import { Checkbox, Label } from '#lib';
	import {
		BookskySticker,
		Sticker,
		StickerMaterialPicker,
		StickerPicker,
		readBookskyLook,
		stickerMaterials,
		type StickerMaterial,
		type StickerProvider,
		type StickerRegion
	} from '#lib/stickers.js';
	import { bookskyDesigns, outlineMask, stickerOptions as options } from './sticker-fixtures.js';

	let { name, compact = false }: { name: string; compact?: boolean } = $props();
	let selected = $state('');
	let upload = $state<HTMLInputElement>();
	let material = $state<StickerMaterial>('Holo');
	let spot = $state(false);
	let tray = $state<HTMLElement>();
	let collected = $state(0);

	// Spot foil: a second material where a mask has alpha. Here, the outline and face.
	let regions = $state.raw<StickerRegion[]>();
	$effect(() => {
		if (!spot) return void (regions = undefined);
		const mask = new Image();
		mask.onload = () => (regions = [{ material: 'Gold', mask }]);
		mask.src = outlineMask;
		return () => (mask.onload = null);
	});

	const provider: StickerProvider = async ({ source, query, cursor }) => {
		const items = options.filter(
			(item, index) =>
				(source === 'explore' || (source === 'created' ? index % 3 === 0 : index % 3 !== 0)) &&
				item.name.toLowerCase().includes(query.toLowerCase())
		);
		const start = Number(cursor ?? 0);
		return {
			items: items.slice(start, start + 12),
			cursor: items.length > start + 12 ? String(start + 12) : undefined
		};
	};
</script>

{#if name === 'Sticker'}
	{#if compact}
		<div class="flex flex-wrap items-center justify-center gap-3">
			{#each ['Gold', 'Holo', 'Sparkle'] as const as finish, i (finish)}
				<Sticker
					src={options[i].previewUrl}
					alt={options[i].alt}
					material={finish}
					class="size-20"
				/>
			{/each}
		</div>
	{:else}
		<div class="flex w-full max-w-xl flex-col items-center gap-6">
			<Sticker
				src={options[0].previewUrl}
				alt={options[0].alt}
				{material}
				{regions}
				tilt
				sway
				peel={{ touch: 'up', target: () => tray, ondrop: () => collected++ }}
				loading="eager"
				class="size-56 touch-none drop-shadow-lg"
			/>
			<div class="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
				<Label><Checkbox bind:checked={spot} />Gold outline</Label>
				<div
					bind:this={tray}
					role="status"
					class="rounded-ui border border-dashed border-base-400 px-4 py-2 text-sm text-base-700 transition-colors duration-(--atmo-duration) data-sticker-over:border-accent-500 data-sticker-over:bg-accent-500/10 dark:border-base-600 dark:text-base-300"
				>
					Drag here · {collected}
				</div>
			</div>
			<ul class="grid w-full grid-cols-4 gap-3 sm:grid-cols-6">
				{#each stickerMaterials as finish, i (finish)}
					<li class="grid justify-items-center gap-1 text-xs text-base-700 dark:text-base-300">
						<Sticker
							src={options[(i * 5) % options.length].previewUrl}
							alt=""
							material={finish}
							class="aspect-square w-full max-w-20"
						/>
						{finish}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
{:else if name === 'StickerMaterialPicker'}
	<div class="flex w-full max-w-xs flex-col items-center gap-4">
		{#if !compact}
			<Sticker
				src={options[5].previewUrl}
				alt={options[5].alt}
				{material}
				tilt
				loading="eager"
				class="size-40 drop-shadow-lg"
			/>
		{/if}
		<div class="w-full">
			<StickerMaterialPicker
				bind:value={material}
				source={options[5].previewUrl}
				materials={compact ? stickerMaterials.slice(0, 8) : undefined}
			/>
		</div>
	</div>
{:else if name === 'BookskySticker'}
	<ul
		class={['grid w-full gap-4', compact ? 'grid-cols-3' : 'max-w-xl grid-cols-2 sm:grid-cols-4']}
	>
		{#each compact ? bookskyDesigns.slice(0, 3) : bookskyDesigns as design (design.name)}
			<li class="grid justify-items-center gap-1 text-xs text-base-700 dark:text-base-300">
				<a href="#{encodeURIComponent(design.name)}" class="block w-full rounded-ui">
					<BookskySticker
						preview={design.preview}
						image={design.image}
						look={readBookskyLook(design.record).look}
						alt={design.name}
						loading="eager"
						class="aspect-square w-full"
					/>
				</a>
				{#if !compact}{design.name}{/if}
			</li>
		{/each}
	</ul>
{:else}
	<div class="w-full max-w-sm">
		<StickerPicker
			{provider}
			onselect={({ name }) => (selected = name)}
			onupload={compact ? undefined : () => upload?.click()}
		/>
		<input
			type="file"
			hidden
			bind:this={upload}
			accept="image/png,image/webp"
			onchange={() => (selected = upload?.files?.[0]?.name ?? '')}
		/>
		{#if selected}<p role="status" class="mt-2 text-center text-sm">Selected: {selected}</p>{/if}
	</div>
{/if}
