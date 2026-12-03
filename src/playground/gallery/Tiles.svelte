<script lang="ts">
	import { page } from '$app/state';
	import { coast, forest } from './fixtures.js';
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
	const card = {
		title: 'Anatomy of a Protist',
		description: 'An interactive diagram of a single-celled ciliate.',
		author: { did: pointer.did, handle: 'robin.berjon.com' }
	};
	const embeds = [
		tileLinkEmbed({ host, loadCard: async () => card, authorHref: () => '/components' })
	];
	// Where space is tight (a stream's description, comments): the small card.
	const compactEmbeds = [
		tileLinkEmbed({
			host,
			compact: true,
			loadCard: async () => ({ ...card, image: new URL(forest, page.url.origin).href }),
			authorHref: () => '/components'
		})
	];
	const protist = `at://${pointer.did}/ing.dasl.masl/3n3p2o7y7g22o`;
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
		image={new URL(coast, page.url.origin).href}
		presentation={fullscreen ? 'fullscreen' : 'inline'}
		warning={warned ? 'Content warning' : undefined}
		playable={!blocked}
		reason={blocked ? 'Blocked account' : undefined}
	/>
	<TilePlayer
		{pointer}
		{author}
		{host}
		compact
		title="Mini-apps arrive on mu!"
		image={new URL(coast, page.url.origin).href}
		warning={warned ? 'Content warning' : undefined}
		playable={!blocked}
		reason={blocked ? 'Blocked account' : undefined}
		class="max-w-sm"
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
		<RichText
			text={`Live every Tuesday. Today's mini-app:\n${protist}`}
			detectLinks
			embeds={compactEmbeds}
			class="max-w-sm text-sm"
		/>
		<RichTextEditor label="Text with a mini-app" markdown {embeds} bind:value={text} />
	{/if}
</div>
