<script lang="ts">
	// Text that is edited where it stands. It is plain text until it is clicked; then the kit's
	// editor takes its place, with the cursor where the click was. Enter finishes a single line,
	// Escape finishes any text, and both give the focus back to the card around it.
	import { untrack } from 'svelte';
	import type { Editor } from '@tiptap/core';
	import { InlineEditor, RichText, RichTextEditor, cn } from '#lib';
	import { parseRichText } from '#lib/richtext.js';

	let {
		value = $bindable(''),
		label,
		placeholder = '',
		multiline = false,
		markdown = false,
		armed = true,
		quiet = false,
		reveal = false,
		class: className,
		onedit
	}: {
		value?: string;
		label: string;
		placeholder?: string;
		multiline?: boolean;
		/** Formatted text: headings, lists, links. */
		markdown?: boolean;
		/** Whether a click edits. On touch a card is selected first. */
		armed?: boolean;
		/** An optional line: while empty it shows only when `reveal` is set, so the page looks as published. */
		quiet?: boolean;
		reveal?: boolean;
		class?: string;
		/** Editing starts: the card selects itself without opening its settings. */
		onedit?: () => void;
	} = $props();

	let editing = $state(false);
	let editor = $state<Editor | null>(null);
	let host = $state<HTMLElement>();
	let point: { left: number; top: number } | undefined;
	let down = { x: 0, y: 0 };

	function start(event?: MouseEvent) {
		// The end of a drag is not a click into the text.
		if (event && event.detail && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4)
			return;
		if (!armed) return;
		event?.stopPropagation();
		point = event?.detail ? { left: event.clientX, top: event.clientY } : undefined;
		editing = true;
		onedit?.();
	}
	$effect(() => {
		const instance = editor;
		if (!editing || !instance) return;
		untrack(() => {
			const at = point && instance.view.posAtCoords(point)?.pos;
			instance.commands.focus(at ?? 'end');
		});
		// Leaving by a key ends editing first; the field's own blur then has nothing to do.
		const blur = () => {
			if (untrack(() => editing)) editing = false;
		};
		instance.on('blur', blur);
		return () => void instance.off('blur', blur);
	});
	function leave() {
		const card = host?.closest<HTMLElement>('[data-node]');
		editing = false;
		card?.focus({ preventScroll: true });
	}
	function keydown(event: KeyboardEvent) {
		// The card around it has its own keys.
		event.stopPropagation();
		if (event.key === 'Escape' || (event.key === 'Enter' && !multiline && !markdown)) {
			event.preventDefault();
			leave();
		}
	}
</script>

{#if editing}
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		bind:this={host}
		class="min-w-0 cursor-text"
		onkeydowncapture={keydown}
		onclick={(event) => event.stopPropagation()}
		onpointerdown={(event) => event.stopPropagation()}
	>
		{#if markdown}
			<RichTextEditor bind:value bind:editor markdown {label} {placeholder} class={className} />
		{:else}
			<InlineEditor
				bind:value
				bind:editor
				{label}
				{placeholder}
				singleLine={!multiline}
				class={className}
			/>
		{/if}
	</div>
{:else if value || !quiet || reveal}
	<div
		data-inline
		role="button"
		tabindex={armed ? 0 : -1}
		aria-label="{label}: {value || 'empty'}"
		class={cn(
			'min-w-0 rounded-sm outline-offset-4 outline-accent-700 focus-visible:outline-2 dark:outline-accent-300',
			armed && 'cursor-text',
			!multiline && !markdown && 'truncate',
			multiline && 'whitespace-pre-wrap',
			className,
			!value && 'opacity-45'
		)}
		onpointerdown={(event) => (down = { x: event.clientX, y: event.clientY })}
		onclick={start}
		onkeydown={(event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			event.stopPropagation();
			start();
		}}
	>
		{#if markdown && value}
			<RichText content={parseRichText(value, { markdown: true })} />
		{:else}
			{value || placeholder}
		{/if}
	</div>
{/if}
