<script lang="ts">
	import RichTextEditor from '../lib/components/RichTextEditor.svelte';
	import { setLinkEmbeds } from '../lib/embeds/context.js';
	import type { LinkEmbedOptions } from '../lib/embeds/types.js';

	// An editor under an app's `setLinkEmbeds`.
	let { options, value }: { options: LinkEmbedOptions; value: string } = $props();
	setLinkEmbeds(() => options);
</script>

<RichTextEditor label="Text" markdown embeds {value} />
