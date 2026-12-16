<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Modal, ToggleGroup, ToggleGroupItem } from '#lib';
	import {
		Sticker,
		StickerBook,
		StickerPage,
		StickerPocket,
		requestStickerOrientation,
		stickerBookPocket,
		stickerOrientationAvailable,
		type StickerBookItem,
		type StickerBookValue
	} from '#lib/stickers.js';
	import { bookOrigins, bookStickers, bookValue } from './sticker-book-fixtures.js';

	let { name, compact = false }: { name: string; compact?: boolean } = $props();
	// The host owns the value. Nothing here is saved or sent anywhere.
	let book = $state.raw<StickerBookValue>(bookValue);
	let mode = $state('edit');
	const editable = $derived(mode !== 'view');
	let inspected = $state.raw<StickerBookItem>();
	let open = $state(false);
	let picked = $state('');
	const pocket = stickerBookPocket(bookValue, bookStickers);
	// Following the device is offered on phones, on secure pages, and starts with a tap.
	let canFollow = $state(false);
	let following = $state(false);
	onMount(() => {
		canFollow = stickerOrientationAvailable() && matchMedia('(pointer: coarse)').matches;
	});
</script>

<svelte:head>
	{#each bookOrigins as origin (origin)}<link rel="preconnect" href={origin} />{/each}
</svelte:head>

{#if name === 'StickerBook'}
	{#if compact}
		<div class="mx-auto w-full max-w-md p-4">
			<StickerBook {book} stickers={bookStickers} />
		</div>
	{:else}
		<div class="flex min-h-dvh flex-col items-center gap-3 px-3 py-3 sm:px-6 sm:py-5">
			<ToggleGroup aria-label="Mode" value={mode} onValueChange={(next) => (mode = next || mode)}>
				<ToggleGroupItem value="edit">Editing</ToggleGroupItem>
				<ToggleGroupItem value="view">Viewing</ToggleGroupItem>
			</ToggleGroup>
			{#if canFollow && !following}
				<Button
					size="sm"
					variant="secondary"
					onclick={async () => (following = await requestStickerOrientation())}
					>Tilt with phone</Button
				>
			{/if}
			<StickerBook
				{book}
				stickers={bookStickers}
				{editable}
				orientation={following}
				onchange={(next) => (book = next)}
				oninspect={(sticker) => {
					inspected = sticker;
					open = true;
				}}
			/>
		</div>
		<Modal bind:open title={inspected?.name ?? ''} description={inspected?.alt} class="max-w-xs">
			{#if inspected}
				<div class="grid justify-items-center gap-3">
					<Sticker
						src={inspected.booksky?.preview[0] ?? inspected.src}
						fallbackSrc={inspected.fallbackSrc}
						alt={inspected.alt}
						material={inspected.material}
						booksky={inspected.booksky}
						tilt
						sway
						loading="eager"
						class="size-48 drop-shadow-lg"
					/>
					<p class="text-sm text-base-600 dark:text-base-400">
						{inspected.booksky ? 'Booksky' : (inspected.material ?? 'Matte')}
					</p>
				</div>
			{/if}
		</Modal>
	{/if}
{:else if name === 'StickerPage'}
	<div class={['mx-auto w-full', compact ? 'max-w-52' : 'max-w-sm']}>
		<StickerPage page={bookValue.pages[1]} stickers={bookStickers} number={2} />
	</div>
{:else}
	<div class="mx-auto grid w-full max-w-md gap-2">
		<StickerPocket
			stickers={compact ? pocket.slice(0, 4) : pocket}
			onpick={(sticker) => (picked = sticker.name)}
		/>
		{#if picked}<p role="status" class="text-center text-sm">{picked}</p>{/if}
	</div>
{/if}
