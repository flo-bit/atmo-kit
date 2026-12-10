<script lang="ts" generics="K extends TangledLink['kind'], Data">
	import { tick, untrack, type Snippet } from 'svelte';
	import Button from '../../components/Button.svelte';
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import { readTangledLink } from '../api.js';
	import { TangledHostError } from '../http.js';
	import { embedLabels, type TangledLinkEmbedRef } from '../link-embeds.js';
	import type { TangledLink } from '../links.js';

	// What a Tangled link embed shows: its `data` when that was loaded ahead, else what it reads
	// when mounted. The ordinary link stays while loading and when there is nothing to show or
	// the read failed. A read that needs a knot or PDS the app's `hosts` leave out waits for
	// its Load button.
	let {
		embed,
		children
	}: {
		embed: LinkEmbedProps<TangledLinkEmbedRef<K>, Data>;
		children: Snippet<[Data]>;
	} = $props();

	const BLOCKED = Symbol('blocked');
	let found = $state.raw<{ url: string; any: boolean; value: Data | null | typeof BLOCKED }>();
	// The link whose Load button was pressed: it may contact any host.
	let allowed = $state<string>();
	let box = $state<HTMLElement>();

	$effect(() => {
		const { url, ref, data, clickToLoad } = embed;
		// Behind the app's load button, the click was given already.
		const any = !!clickToLoad || allowed === url;
		if (data !== undefined) return;
		if (untrack(() => found?.url === url && (found.value !== BLOCKED || found.any === any))) return;
		const controller = new AbortController();
		const { fetch, timeout, hosts } = ref.options;
		readTangledLink(ref.link as TangledLink, {
			fetch,
			timeout,
			hosts: any ? 'any' : hosts,
			signal: controller.signal
		}).then(
			(value) => {
				if (!controller.signal.aborted) found = { url, any, value: (value as Data) ?? null };
			},
			(error) => {
				if (controller.signal.aborted) return;
				found = { url, any, value: error instanceof TangledHostError ? BLOCKED : null };
			}
		);
		return () => controller.abort();
	});

	let value = $derived(
		embed.data !== undefined
			? embed.data
			: found?.url === embed.url && found.value !== BLOCKED
				? found.value
				: undefined
	);
	let blocked = $derived(
		embed.data === undefined && found?.url === embed.url && found.value === BLOCKED
	);

	async function load() {
		allowed = embed.url;
		// The button goes; the content that takes its place keeps the focus.
		await tick();
		box?.focus();
	}
</script>

{#snippet content()}
	{#if value}{@render children(value)}{:else}{@render embed.fallback()}{/if}
{/snippet}

{#if blocked && allowed !== embed.url}
	{@render embed.fallback()}
	<Button variant="secondary" size="sm" onclick={load}>
		Load {embedLabels[embed.ref.link.kind]}
	</Button>
{:else if allowed === embed.url}
	<div bind:this={box} tabindex="-1" class="min-w-0 outline-none">{@render content()}</div>
{:else}{@render content()}{/if}
