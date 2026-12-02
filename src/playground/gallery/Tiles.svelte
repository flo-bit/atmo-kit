<script lang="ts">
	import { coast } from './fixtures.js';
	import { Checkbox, Label } from '#lib';
	import { TilePlayer, createTileHost, parseTilePointer } from '#lib/tiles.js';
	let { compact = false }: { name: string; compact?: boolean } = $props();

	// A real tile by a real author. Nothing is fetched until Play is pressed; then its record
	// and files come from the author's PDS and it runs on DASL's public loading server.
	const pointer = parseTilePointer({
		uri: 'at://did:plc:izttpdp3l6vss5crelt5kcux/ing.dasl.masl/muni-apps-announce',
		cid: 'bafyreiethszxf7fkrwuozaw24qdek3t27qr7l4up2q43n3lehyqkypk4za'
	})!;
	const author = { did: pointer.did, handle: 'robin.berjon.com', href: '/components' };
	const host = createTileHost({ maxRunning: 1 });

	let fullscreen = $state(false),
		warned = $state(false),
		blocked = $state(false);
</script>

<div class="w-full max-w-xl space-y-5">
	<TilePlayer
		{pointer}
		{author}
		{host}
		title="Mini-apps arrive on mu!"
		description="We're taking the social internet to the next level."
		image={coast}
		presentation={fullscreen ? 'fullscreen' : 'inline'}
		warning={warned ? 'Content warning' : undefined}
		playable={!blocked}
		reason={blocked ? 'Blocked account' : undefined}
	/>
	{#if !compact}
		<div class="flex flex-wrap gap-x-6 gap-y-2">
			<Label><Checkbox bind:checked={fullscreen} />Open over the page</Label>
			<Label><Checkbox bind:checked={warned} />Content warning</Label>
			<Label><Checkbox bind:checked={blocked} />Not playable</Label>
		</div>
		<p class="text-sm text-base-600 dark:text-base-400">
			Pressing Play loads a real mini-app from its author's server.
		</p>
	{/if}
</div>
