<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledCode from '../TangledCode.svelte';
	import type { TangledSnippet } from '../types.js';
	import { loaded } from './loaded.svelte.js';
	import SourceLink from './SourceLink.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'snippet'>, TangledSnippet> = $props();
	const snippet = loaded(() => props);
</script>

{#if snippet.value}
	<div class="grid min-w-0 grid-cols-1 gap-1.5">
		<TangledCode
			code={snippet.value.text}
			path={snippet.value.name}
			maxLines={props.compact ? 8 : 14}
		/>
		<SourceLink href={snippet.value.url} text={snippet.value.description || 'View on Tangled'} />
	</div>
{:else}{@render props.fallback()}{/if}
