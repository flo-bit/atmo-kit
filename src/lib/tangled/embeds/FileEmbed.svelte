<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import { repoLabel } from '../format.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledCode from '../TangledCode.svelte';
	import type { TangledFile } from '../types.js';
	import { loaded } from './loaded.svelte.js';
	import SourceLink from './SourceLink.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'file'>, TangledFile> = $props();
	const file = loaded(() => props);
</script>

{#if file.value}
	<div class="grid min-w-0 grid-cols-1 gap-1.5">
		<TangledCode
			code={file.value.text}
			path={file.value.path}
			start={file.value.start}
			maxLines={props.compact ? 8 : 20}
		/>
		<SourceLink href={file.value.url} text={`${repoLabel(file.value.repo)} · ${file.value.ref}`} />
	</div>
{:else}{@render props.fallback()}{/if}
