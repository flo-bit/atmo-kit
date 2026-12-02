<script lang="ts">
	import { coast } from './fixtures.js';
	import { Checkbox, Label, RichText, RichTextEditor } from '#lib';
	import { parseRichText } from '#lib/richtext.js';
	import { TilePlayer, createTileHost, parseTilePointer, tileLinkEmbed } from '#lib/tiles.js';
	let { compact = false }: { name: string; compact?: boolean } = $props();

	// A real tile by a real author. Nothing is fetched until Play is pressed; then its record
	// and files come from the author's PDS and it runs on DASL's public loading server.
	const pointer = parseTilePointer({
		uri: 'at://did:plc:izttpdp3l6vss5crelt5kcux/ing.dasl.masl/muni-apps-announce',
		cid: 'bafyreiethszxf7fkrwuozaw24qdek3t27qr7l4up2q43n3lehyqkypk4za'
	})!;
	const author = { did: pointer.did, handle: 'robin.berjon.com', href: '/components' };
	const host = createTileHost({ maxRunning: 1 });

	// A line that is only a tile's at-URI, shown as the same player. The card is the app's; a
	// real app loads it on the server, e.g. with `loadTileCard`.
	const embeds = [
		tileLinkEmbed({
			host,
			loadCard: async () => ({
				title: 'Anatomy of a Protist',
				description: 'An interactive diagram of a single-celled ciliate.',
				author: { did: pointer.did, handle: 'robin.berjon.com' }
			}),
			authorHref: () => '/components'
		})
	];
	let text = $state(
		`Pick any of its twelve parts:\n\nat://${pointer.did}/ing.dasl.masl/3n3p2o7y7g22o\n\nMore below.`
	);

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
		<RichText content={parseRichText(text, { markdown: true })} {embeds} />
		<RichTextEditor label="Text with a mini-app" markdown {embeds} bind:value={text} />
	{/if}
</div>
