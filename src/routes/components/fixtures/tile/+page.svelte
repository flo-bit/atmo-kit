<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { TilePlayer, parseTilePointer } from '#lib/tiles.js';
	import { fixtureTileHost } from '../../../../playground/tile-fixture.js';

	// A page for the kit's browser tests of TilePlayer (src/tests/tiles.e2e.ts): a player with
	// a local stand-in for a tile, in a page long enough to scroll.
	const pointer = parseTilePointer({
		uri: 'at://did:plc:izttpdp3l6vss5crelt5kcux/ing.dasl.masl/fixture',
		cid: 'bafyreiethszxf7fkrwuozaw24qdek3t27qr7l4up2q43n3lehyqkypk4za'
	})!;
	const query = page.url.searchParams;
	const guard = query.get('guard');
	const host = fixtureTileHost({
		scrollGuard: guard === 'off' ? false : guard === 'gate' ? 'gate' : 'undo',
		closeAfter: Number(query.get('closeAfter') ?? 3000),
		guardFocus: query.get('focus') === 'guard',
		// The record the tile is loaded from: the posted one, or one published since.
		cid:
			query.get('record') === 'republished'
				? 'bafyreicm2beeameqw6kxk23k2ycbcnxl5nquiomhldr6b6l4sn4n5tmwsi'
				: pointer.cid
	});
	let shown = $state(true);
	// The host's theme as an app may give it, over what the page shows (`?accent=`).
	const theme = query.get('accent') ? { accent: query.get('accent')! } : undefined;
	let liked = $state(0);

	const frame = () => document.querySelector<HTMLIFrameElement>('[data-tile] iframe');
	const ask = (message: object, answer: string) =>
		new Promise<void>((resolve) => {
			const done = () => {
				clearTimeout(timer);
				removeEventListener('message', on);
				resolve();
			};
			const on = (event: MessageEvent) => {
				if (event.data === answer) done();
			};
			// A tile that was stopped meanwhile never answers.
			const timer = setTimeout(done, 1000);
			addEventListener('message', on);
			frame()?.contentWindow?.postMessage(message, '*');
		});
	// What the tile says it received, as the fixture's tile reports it.
	const received: unknown[] = [];
	onMount(() => {
		addEventListener('message', (event) => {
			if (event.data?.fixture === 'received') received.push(event.data.payload);
		});
		Object.assign(window, {
			tileFixture: {
				/** The tile adds `count` history entries of its own. */
				push: (count: number) => ask({ push: count }, 'pushed'),
				/** The tile scrolls the page to itself. */
				scroll: () => ask({ scroll: true }, 'scrolled'),
				/** The tile's script takes the keyboard, with no one pressing. */
				grab: () => ask({ grab: true }, 'grabbed'),
				/** The tile calls tp-data's `listen()`. */
				listen: () => frame()?.contentWindow?.postMessage({ listen: true }, '*'),
				/** The data payloads the tile was sent, in order. */
				received: () => received,
				/** The player is taken off the page, as when its post is filtered. */
				remove: () => (shown = false)
			}
		});
	});
</script>

{#if query.get('top')}
	<!-- An app's own top bar, which stays put. -->
	<div data-app-bar class="sticky top-0 z-30 bg-base-200" style:height="{query.get('top')}px"></div>
{/if}
<main class="mx-auto max-w-xl p-4">
	<h1 class="text-lg font-semibold">Tile player fixture</h1>
	<div style:height={query.get('above') ?? '40px'}></div>
	{#if shown}
		<TilePlayer
			{pointer}
			{host}
			title="A post's own title"
			description="Words the poster chose."
			author={{ did: pointer.did, handle: 'robin.example.com', href: '/components/Button' }}
			presentation={query.get('presentation') === 'fullscreen' ? 'fullscreen' : 'inline'}
			top={Number(query.get('top') ?? 0)}
			chrome={Number(query.get('chrome') ?? 0)}
			support={{ supported: true, contained: query.get('contained') !== '0' }}
			{theme}
		/>
	{/if}
	<p class="mt-4 flex gap-4">
		<button type="button" onclick={() => liked++}>Like ({liked})</button>
		<a href={resolve('/components/[name]', { name: 'Badge' })}>Elsewhere</a>
	</p>
	<div style:height="250vh"></div>
</main>
