<script lang="ts">
	import { linkEmbedOptions } from '../embeds/context.js';
	import type { LinkEmbedProps } from '../embeds/types.js';
	import type { TileCard } from './card.js';
	import type { TileLinkEmbedRef } from './link-embed.js';
	import TilePlayer from './TilePlayer.svelte';

	let { url, ref, data, fallback }: LinkEmbedProps<TileLinkEmbedRef, TileCard> = $props();

	let found = $state<{ url: string; card: TileCard | null }>();
	let card = $derived(
		data !== undefined || !ref.options.loadCard ? data : found?.url === url ? found.card : undefined
	);
	$effect(() => {
		const loadCard = ref.options.loadCard;
		if (data !== undefined || !loadCard) return;
		const pointer = ref.pointer;
		const link = url;
		const controller = new AbortController();
		loadCard(pointer, { signal: controller.signal })
			.then((loaded) => {
				if (!controller.signal.aborted) found = { url: link, card: loaded ?? null };
			})
			.catch(() => {});
		return () => controller.abort();
	});

	// Moderation only gets stricter: a block in the card (e.g. from the server) stands.
	let verdict = $derived.by(() => {
		const own = ref.options.verdict?.(ref.pointer, card);
		return {
			playable: card?.playable !== false && own?.playable !== false,
			reason: own?.reason ?? card?.reason,
			warning: own?.warning ?? card?.warning
		};
	});
	// An app that wants a click before anything loads gets the card without its picture.
	const context = linkEmbedOptions();
	let gated = $derived.by(() => {
		const clickToLoad = context().clickToLoad;
		return typeof clickToLoad === 'function' ? clickToLoad(ref.embed) : !!clickToLoad;
	});
	let author = $derived.by(() => {
		const did = ref.pointer.did;
		const handle = card?.author?.did === did ? card.author.handle : undefined;
		return { did, handle, href: ref.options.authorHref?.(did, handle) };
	});
</script>

{#if card === null || (card === undefined && ref.options.loadCard)}{@render fallback()}
{:else}
	<TilePlayer
		pointer={ref.pointer}
		title={card?.title}
		description={card?.description}
		image={gated ? undefined : card?.image}
		{author}
		playable={verdict.playable}
		reason={verdict.reason}
		warning={verdict.warning}
		presentation={ref.options.presentation}
		allowFullscreen={ref.options.allowFullscreen}
		chrome={ref.options.chrome}
		top={ref.options.top}
		host={ref.options.host}
	/>
{/if}
