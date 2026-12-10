<script lang="ts" module>
	export type TangledCodeProps = {
		code: string;
		/** File name or path, shown in the header; it also picks the language. */
		path?: string;
		/** A language name or alias, instead of the one the path gives. */
		language?: string;
		/** Number the lines, the first one with this. */
		start?: number;
		/** Show this many lines and a button for the rest. */
		maxLines?: number;
		class?: string;
	};
</script>

<script lang="ts">
	import { Check, Copy } from '@sketchyicons/svelte';
	import Icon from '../components/Icon.svelte';
	import IconButton from '../components/IconButton.svelte';
	import { action, focus, line, muted, recess } from '../styles.js';
	import { cn } from '../utils.js';
	import {
		MAX_GUESS_LENGTH,
		MAX_HIGHLIGHT_LENGTH,
		codeLanguageOf,
		codeLines,
		type CodePiece
	} from './code.js';
	import '../articles/code-theme.css';

	let { code, path, language, start, maxLines, class: className }: TangledCodeProps = $props();

	// Plain text first, colours once the highlighter and the grammar have loaded.
	let colored = $state.raw<{ code: string; lines: CodePiece[][] }>();
	$effect(() => {
		const source = code;
		const choice = codeLanguageOf(path, language);
		if (!choice || source.length > MAX_HIGHLIGHT_LENGTH) return;
		let current = true;
		void (async () => {
			const tools = await import('../editor/highlight.js');
			let name: string | undefined;
			if (choice === 'auto') {
				if (source.length > MAX_GUESS_LENGTH) return;
				const auto = (await import('../richtext/code-languages.js')).CODE_LANGUAGES.filter(
					(known) => known.auto
				);
				await Promise.allSettled(auto.map(tools.loadLanguage));
				name = tools.detect(
					source,
					auto.map((known) => known.name)
				);
			} else {
				await tools.loadLanguage(choice);
				name = choice.name;
			}
			if (current && name)
				colored = { code: source, lines: codeLines(source, tools.highlight(source, name)) };
		})().catch(() => {});
		return () => {
			current = false;
		};
	});

	let lines = $derived(colored?.code === code ? colored.lines : codeLines(code));
	let expanded = $state(false);
	let long = $derived(!!maxLines && lines.length > maxLines);
	let shown = $derived(long && !expanded ? lines.slice(0, maxLines) : lines);
	let hidden = $derived(lines.length - shown.length);
	let numbers = $derived(start === undefined ? [] : shown.map((_, index) => start + index));
	let title = $derived(path || 'code');

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
		} catch {
			return;
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 1500);
	}
	const newline = '\n';
</script>

<div class={cn('min-w-0 overflow-hidden rounded-ui border', line, recess, className)}>
	<div class={cn('flex items-center gap-2 border-b py-1 pr-1 pl-3', line)}>
		<span class={cn('min-w-0 flex-1 truncate font-mono text-xs', muted)}>{title}</span>
		<IconButton label="Copy code" variant="ghost" class="size-7" onclick={copy}>
			<Icon img={copied ? Check : Copy} size={15} />
		</IconButton>
		<span role="status" class="sr-only">{copied ? 'Copied' : ''}</span>
	</div>
	<div class="flex min-w-0">
		{#if numbers.length}
			<!-- prettier-ignore -->
			<pre
				aria-hidden="true"
				class={cn('shrink-0 py-2.5 pl-3 text-right font-mono text-[13px] leading-[1.55] select-none', muted)}>{numbers.join(newline)}</pre>
		{/if}
		<!-- A scrolling region needs keyboard access. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<!-- prettier-ignore -->
		<pre
			tabindex="0"
			class={cn('min-w-0 flex-1 overflow-x-auto px-3 py-2.5 font-mono text-[13px] leading-[1.55]', focus)}><code class="article-code">{#each shown as pieces, index (index)}{#each pieces as piece, at (at)}{#if piece.class}<span class={piece.class}>{piece.text}</span>{:else}{piece.text}{/if}{/each}{#if index < shown.length - 1}{newline}{/if}{/each}</code></pre>
	</div>
	{#if long}
		<button
			type="button"
			class={cn(
				'block w-full cursor-pointer border-t px-3 py-1.5 text-left text-xs',
				line,
				action,
				focus
			)}
			aria-expanded={expanded}
			onclick={() => (expanded = !expanded)}
		>
			{expanded ? 'Show less' : `Show ${hidden} more ${hidden === 1 ? 'line' : 'lines'}`}
		</button>
	{/if}
</div>
