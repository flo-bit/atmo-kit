<script lang="ts">
	// Settings next to the thing: a popover on wide screens, a sheet from the bottom on phones.
	// The page stays visible and live behind both.
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Modal, Popover, cn } from '#lib';

	let {
		open = $bindable(false),
		title,
		anchor = null,
		side = 'bottom',
		align = 'center',
		button,
		class: className,
		children
	}: {
		open?: boolean;
		title: string;
		/** The element the popover points at when there is no button. */
		anchor?: HTMLElement | null;
		side?: 'top' | 'right' | 'bottom' | 'left';
		align?: 'start' | 'center' | 'end';
		button?: Snippet<[{ props: Record<string, unknown> }]>;
		class?: string;
		children: Snippet;
	} = $props();

	const phone = new MediaQuery('(width < 40rem)', false);
	let overlay = $state<HTMLElement | null>(null);
	$effect(() => overlay?.style.setProperty('background', 'transparent'));
</script>

{#if phone.current}
	{@render button?.({ props: { onclick: () => (open = true) } })}
	<Modal
		bind:open
		{title}
		bind:overlayRef={overlay}
		onOpenAutoFocus={(event) => event.preventDefault()}
		class="top-auto bottom-0 left-0 max-h-[72dvh] w-full max-w-none translate-x-0 translate-y-0 rounded-b-none border-x-0 border-b-0 p-5 pb-8 [&>header]:mb-3 [&>header_h2]:text-base"
	>
		{@render children()}
	</Modal>
{:else}
	<Popover
		bind:open
		customAnchor={button ? undefined : anchor}
		{side}
		{align}
		collisionPadding={12}
		aria-label={title}
		class={cn('max-h-[min(34rem,calc(100dvh-2rem))] w-80 overflow-y-auto', className)}
	>
		{#snippet trigger({ props })}{@render button?.({ props })}{/snippet}
		{@render children()}
	</Popover>
{/if}
