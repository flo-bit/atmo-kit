<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '../components/Button.svelte';

	let {
		text,
		account,
		space,
		answer
	}: {
		text: string;
		account: string;
		space?: string;
		answer: (allow: boolean) => void;
	} = $props();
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
	aria-label="Confirm change"
	oncancel={() => answer(false)}
	class="fixed inset-0 m-auto w-[min(24rem,90vw)] rounded-ui bg-base-50 p-5 text-base-950 backdrop:bg-black/60 dark:bg-base-925 dark:text-base-50"
>
	<p class="font-semibold wrap-anywhere">{text}</p>
	<p class="mt-2 text-sm wrap-anywhere">{space ? `Space: ${space}` : 'Public record'}</p>
	<p class="text-sm wrap-anywhere">Account: {account}</p>
	<div class="mt-5 flex justify-end gap-2">
		<Button variant="secondary" onclick={() => answer(false)}>Cancel</Button>
		<Button disabled={!armed} onclick={() => armed && answer(true)}>Confirm</Button>
	</div>
</dialog>
