<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Button, cn } from '#lib';
	import type { PageEditor } from './editor.svelte.js';
	import './page.css';

	let {
		ed,
		title,
		preview = false,
		takesOver = false,
		class: className,
		children
	}: {
		ed: PageEditor;
		title: string;
		/** The variant sets the grid size itself (it has its own preview). */
		preview?: boolean;
		/** The variant decides itself what counts as a touch screen. */
		takesOver?: boolean;
		class?: string;
		children: Snippet;
	} = $props();

	const phone = new MediaQuery('(width < 40rem)', false);
	$effect(() => {
		if (!takesOver) ed.phone = phone.current;
		if (!preview) ed.bp = phone.current ? 'default' : 'wide';
	});

	// The page's mode is the document's while it is edited, so popovers and sheets match.
	$effect(() => {
		const scheme = ed.theme.scheme;
		const classes = document.documentElement.classList;
		classes.toggle('light', scheme === 'light');
		classes.toggle('dark', scheme === 'dark');
		// The kit's `:root { color-scheme: light dark }` wins over its `:where(.dark)` on <html>.
		document.documentElement.style.colorScheme = scheme === 'auto' ? '' : scheme;
		return () => {
			classes.remove('light', 'dark');
			document.documentElement.style.colorScheme = '';
		};
	});
</script>

<svelte:head><title>{title} · Page editor · Atmo Kit</title></svelte:head>

<div
	class={cn(
		'atmo min-h-dvh bg-base-50 text-base-950 dark:bg-base-925 dark:text-base-50',
		ed.theme.base,
		ed.theme.accent,
		className
	)}
>
	{@render children()}
	{#if ed.undo}
		<div
			role="status"
			class="fixed bottom-24 left-1/2 z-40 flex min-h-10 -translate-x-1/2 items-center gap-1 rounded-ui border border-base-300 bg-base-50 py-1 pr-1 pl-4 text-[.8125rem] whitespace-nowrap dark:border-base-800 dark:bg-base-900"
		>
			{ed.undo.label}
			{#if ed.undo.run}
				<Button variant="link" size="sm" class="px-3" onclick={ed.undo.run}
					>{ed.undo.action ?? 'Undo'}</Button
				>
			{:else}<span class="w-3"></span>{/if}
		</div>
	{/if}
</div>
