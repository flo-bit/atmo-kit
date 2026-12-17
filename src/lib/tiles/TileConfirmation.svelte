<script lang="ts">
	import { onMount } from 'svelte';
	import { isHandle } from '@atcute/lexicons/syntax';
	import type { TileWriteDescription } from './atproto.js';
	import Button from '../components/Button.svelte';

	let {
		text,
		account,
		space,
		answer
	}: {
		text: TileWriteDescription;
		account: string;
		space?: string;
		answer: (allow: boolean) => void;
	} = $props();
	const details = $derived(typeof text === 'string' ? null : text);
	const handle = $derived(details?.accountHandle?.replace(/^@/, ''));
	const identity = $derived(
		handle && handle !== 'handle.invalid' && isHandle(handle) ? `@${handle}` : account
	);
	let dialog: HTMLDialogElement;
	let armed = $state(false);
	onMount(() => {
		dialog.showModal();
		// Cancel is first in focus order; a click already in flight cannot grant consent.
		const timer = setTimeout(() => (armed = true), 600);
		return () => {
			clearTimeout(timer);
			dialog.close();
		};
	});
</script>

<dialog
	bind:this={dialog}
	aria-label={details?.title ?? 'Confirm change'}
	oncancel={() => answer(false)}
	class="fixed inset-0 m-auto w-[min(24rem,90vw)] rounded-ui bg-base-50 p-5 text-base-950 backdrop:bg-black/60 dark:bg-base-925 dark:text-base-50"
>
	{#if details}
		<h2 class="text-xl font-semibold tracking-tight wrap-anywhere">{details.title}</h2>
		<p dir="auto" class="mt-1 max-h-[30dvh] overflow-auto text-base wrap-anywhere">
			{details.subject}
		</p>
		{#if details.message.trim()}
			<p class="mt-2 text-sm wrap-anywhere">{details.message}</p>
		{/if}
		<p class="mt-2 text-sm wrap-anywhere text-base-600 dark:text-base-400">
			<bdi>{identity}</bdi> · {space ? `Space: ${space}` : 'Public'}
		</p>
		<div class="mt-6 grid grid-cols-2 gap-3">
			<Button size="lg" class="px-2 wrap-anywhere" variant="secondary" onclick={() => answer(false)}
				>{details.cancelLabel}</Button
			>
			<Button
				size="lg"
				class="px-2 wrap-anywhere"
				disabled={!armed}
				onclick={() => armed && answer(true)}>{details.confirmLabel}</Button
			>
		</div>
	{:else}
		<p class="font-semibold wrap-anywhere">{text}</p>
		<p class="mt-2 text-sm wrap-anywhere">{space ? `Space: ${space}` : 'Public record'}</p>
		<p class="text-sm wrap-anywhere">Account: {account}</p>
		<div class="mt-5 flex justify-end gap-2">
			<Button variant="secondary" onclick={() => answer(false)}>Cancel</Button>
			<Button disabled={!armed} onclick={() => armed && answer(true)}>Confirm</Button>
		</div>
	{/if}
</dialog>
