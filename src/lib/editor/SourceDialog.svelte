<script lang="ts">
	import Button from '../components/Button.svelte';
	import Modal from '../components/Modal.svelte';
	import Textarea from '../components/Textarea.svelte';

	// The source of raw HTML or front matter in a text being written, edited as it is written.
	let {
		open = $bindable(false),
		title,
		value,
		inline = false,
		onsave,
		onremove,
		onCloseAutoFocus
	}: {
		open?: boolean;
		title: string;
		value: string;
		/** HTML in a line: kept on one line, so that it stays in its paragraph, heading or cell. */
		inline?: boolean;
		onsave: (value: string) => void;
		onremove: () => void;
		onCloseAutoFocus?: (event: Event) => void;
	} = $props();

	let source = $state('');
	let wasOpen = false;
	$effect(() => {
		if (open && !wasOpen) source = value;
		wasOpen = open;
	});
</script>

<Modal bind:open {title} class="max-w-2xl" {onCloseAutoFocus}>
	<form
		class="grid gap-4"
		onsubmit={(event) => {
			event.preventDefault();
			const normalized = source.replace(/\r\n?/g, '\n');
			const next = (inline ? normalized.replace(/\s*\n\s*/g, ' ') : normalized).replace(
				/^\n+|\s+$/g,
				''
			);
			if (next) onsave(next);
			else onremove();
			open = false;
		}}
	>
		<Textarea
			bind:value={source}
			aria-label={title}
			rows={Math.min(16, Math.max(4, value.split('\n').length + 1))}
			spellcheck="false"
			autocomplete="off"
			class="font-mono text-sm"
			data-autofocus
			onkeydown={(event) => {
				if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
					event.preventDefault();
					event.currentTarget.form?.requestSubmit();
				}
			}}
		/>
		<div class="flex items-center justify-between gap-3">
			<Button
				variant="ghost"
				class="-ml-3"
				onclick={() => {
					onremove();
					open = false;
				}}>Remove</Button
			>
			<Button type="submit">Save</Button>
		</div>
	</form>
</Modal>
