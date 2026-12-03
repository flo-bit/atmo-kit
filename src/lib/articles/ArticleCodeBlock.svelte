<script lang="ts">
	import { Check, Copy } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import './code-theme.css';

	// A code block with a copy button. Highlighting is the app's: pass its markup as `html`.
	let {
		value,
		html
	}: {
		value: string;
		/**
		 * Highlighted markup of `value`, inserted as is. Only pass a highlighter's output, which
		 * escapes the code: highlight.js class names (`hljs-keyword`, …) are styled here.
		 */
		html?: string;
	} = $props();
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
		} catch {
			return;
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 1500);
	}
</script>

{#snippet code()}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- app-rendered highlighter output -->
	{#if html}{@html html}{:else}{value}{/if}
{/snippet}

<div class="group relative">
	<!-- A scrolling region needs keyboard access. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<!-- prettier-ignore -->
	<pre
		tabindex="0"
		class="overflow-x-auto rounded-lg bg-base-100 p-4 font-mono text-sm leading-relaxed dark:bg-base-950"><code class="article-code">{@render code()}</code></pre>
	<IconButton
		label={copied ? 'Copied' : 'Copy code'}
		variant="ghost"
		onclick={copy}
		class="absolute top-1.5 right-1.5 size-8 bg-base-100 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 dark:bg-base-950 pointer-coarse:opacity-100"
	>
		<Icon img={copied ? Check : Copy} size={16} />
	</IconButton>
</div>
