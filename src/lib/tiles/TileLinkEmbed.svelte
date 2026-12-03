<script lang="ts">
	import { untrack } from 'svelte';
	import { BROWSER } from 'esm-env';
	import type { LinkEmbedProps } from '../embeds/types.js';
	import { line } from '../styles.js';
	import { cn } from '../utils.js';
	import type { TileCard } from './card.js';
	import { askVerdict, type TileLinkEmbedRef } from './link-embed.js';
	import { TILE_COMPACT_HEIGHT } from './sizing.js';
	import { tileSupport } from './support.js';
	import TilePlayer from './TilePlayer.svelte';

	let {
		url,
		ref,
		data,
		fallback,
		clickToLoad,
		compact: tight,
		by
	}: LinkEmbedProps<TileLinkEmbedRef, TileCard> = $props();

	// A chat asks for the small card whatever the app chose; elsewhere the app's option holds.
	let compact = $derived(Boolean(tight || ref.options.compact));
	// A compact card in a browser that cannot run tiles at all would only lead to an apology:
	// the link stays a link. Taken as able on the server, where the browser is not known.
	const runnable = !BROWSER || tileSupport().supported;

	let found = $state<{ url: string; card: TileCard | null | 'failed' }>();
	let loaded = $derived(
		data !== undefined || !ref.options.loadCard ? data : found?.url === url ? found.card : undefined
	);
	// A card that could not be loaded is not shown: the link stays a link.
	let failed = $derived(loaded === 'failed');
	let card = $derived(loaded === 'failed' ? undefined : loaded);
	$effect(() => {
		const loadCard = ref.options.loadCard;
		// Not even the card is asked for while the moderation is not known, or says to show nothing.
		if (data !== undefined || !loadCard || held) return;
		const pointer = ref.pointer;
		const link = url;
		// Loaded once; one that failed is tried again when what it depends on changes.
		if (untrack(() => found?.url === link && found.card !== 'failed')) return;
		const controller = new AbortController();
		loadCard(pointer, { signal: controller.signal, by })
			.then((value) => {
				if (!controller.signal.aborted) found = { url: link, card: value ?? null };
			})
			.catch(() => {
				if (!controller.signal.aborted) found = { url: link, card: 'failed' };
			});
		return () => controller.abort();
	});

	// Moderation only gets stricter: a block in the card (e.g. from the server) stands.
	let verdict = $derived.by(() => {
		const own = askVerdict(ref.options, ref.pointer, card, { by });
		return {
			playable: card?.playable !== false && own?.playable !== false,
			reason: own?.reason ?? card?.reason,
			warning: own?.warning ?? card?.warning,
			pending: own?.pending === true,
			hidden: own?.hidden === true
		};
	});
	let held = $derived(verdict.pending || verdict.hidden);
	let author = $derived.by(() => {
		const did = ref.pointer.did;
		const handle = card?.author?.did === did ? card.author.handle : undefined;
		return { did, handle, href: ref.options.authorHref?.(did, handle) };
	});
	// The card is still on its way, or whether it may be shown is not known yet.
	let waiting = $derived(
		(card === undefined && !!ref.options.loadCard && !failed) || verdict.pending
	);
</script>

{#if card === null || failed || verdict.hidden || (compact && !runnable)}{@render fallback()}
{:else if waiting}
	{#if compact}
		<!-- Its room, with nothing of the tile in it yet. -->
		<div
			data-embed-pending
			aria-hidden="true"
			class={cn('rounded-ui border', line)}
			style:height="{TILE_COMPACT_HEIGHT}px"
		></div>
	{:else}{@render fallback()}{/if}
{:else}
	<TilePlayer
		pointer={ref.pointer}
		title={card?.title}
		description={card?.description}
		image={clickToLoad ? undefined : card?.image}
		{author}
		playable={verdict.playable}
		reason={verdict.reason}
		warning={verdict.warning}
		{compact}
		presentation={ref.options.presentation}
		allowFullscreen={ref.options.allowFullscreen}
		chrome={ref.options.chrome}
		top={ref.options.top}
		host={ref.options.host}
	/>
{/if}
