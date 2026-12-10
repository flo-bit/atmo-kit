<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import { linesLabel } from '../format.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledCode from '../TangledCode.svelte';
	import type { TangledSnippet } from '../types.js';
	import Loaded from './Loaded.svelte';
	import SourceLink from './SourceLink.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'snippet'>, TangledSnippet> = $props();
</script>

<Loaded embed={props}>
	{#snippet children(snippet)}
		<div class="grid min-w-0 grid-cols-1 gap-1.5">
			<TangledCode code={snippet.text} path={snippet.name} maxLines={props.compact ? 8 : 14} />
			<SourceLink
				href={snippet.url}
				text={[
					snippet.description || 'View on Tangled',
					snippet.truncated &&
						linesLabel({ start: 1, end: snippet.text.split('\n').length, lines: snippet.lines })
				]
					.filter(Boolean)
					.join(' · ')}
			/>
		</div>
	{/snippet}
</Loaded>
