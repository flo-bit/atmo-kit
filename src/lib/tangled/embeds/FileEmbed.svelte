<script lang="ts">
	import type { LinkEmbedProps } from '../../embeds/types.js';
	import { linesLabel, repoLabel } from '../format.js';
	import type { TangledLinkEmbedRef } from '../link-embeds.js';
	import TangledCode from '../TangledCode.svelte';
	import type { TangledFile } from '../types.js';
	import Loaded from './Loaded.svelte';
	import SourceLink from './SourceLink.svelte';

	let props: LinkEmbedProps<TangledLinkEmbedRef<'file'>, TangledFile> = $props();
</script>

<Loaded embed={props}>
	{#snippet children(file)}
		<div class="grid min-w-0 grid-cols-1 gap-1.5">
			<TangledCode
				code={file.text}
				path={file.path}
				start={file.start}
				maxLines={props.compact ? 8 : 20}
			/>
			<SourceLink
				href={file.url}
				text={[repoLabel(file.repo), file.ref, file.truncated && linesLabel(file)]
					.filter(Boolean)
					.join(' · ')}
			/>
		</div>
	{/snippet}
</Loaded>
