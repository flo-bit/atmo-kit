<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import { page } from '$app/state';
	import { RichText, defaultLinkEmbeds } from '#lib';
	import { Channel, StreamChat, StreamPlayer } from '#lib/streamplace.js';
	import { tileLinkEmbed } from '#lib/tiles.js';
	import { fixtureTileHost } from '../../../../playground/tile-fixture.js';

	// A page for the kit's browser tests of compact tile cards (src/tests/tile-cards.e2e.ts): a
	// stream that plays, its chat with a mini-app link, and a description with one. The tile is
	// a local stand-in (src/playground/tile-fixture.ts); nothing leaves the machine.
	const did = 'did:plc:izttpdp3l6vss5crelt5kcux';
	const tile = `at://${did}/ing.dasl.masl/fixture`;
	const streamer = 'did:plc:abcdefghijklmnopqrstuvwx';
	const host = fixtureTileHost();
	const loadCard = async () => ({
		title: 'Fixture tile',
		author: { did, handle: 'robin.example.com' }
	});
	const embeds = [tileLinkEmbed({ host, loadCard }), ...defaultLinkEmbeds];

	let count = 0;
	function message(handle: string, text: string) {
		const at = new Date(Date.now() - 60_000 + ++count * 1000).toISOString();
		const author = `did:plc:${handle.split('.')[0].padEnd(24, 'a').slice(0, 24)}`;
		return {
			$type: 'place.stream.chat.defs#messageView',
			uri: `at://${author}/place.stream.chat.message/m${count}`,
			cid: `c${count}`,
			author: { did: author, handle },
			indexedAt: at,
			record: { $type: 'place.stream.chat.message', text, createdAt: at, streamer }
		};
	}
	const channel = new Channel(streamer, { live: true });
	channel.receive([
		{ $type: 'app.bsky.actor.defs#profileViewBasic', did: streamer, handle: 'forest.example.com' },
		...Array.from({ length: 12 }, (_, index) => message('coast.example.com', `Line ${index + 1}`)),
		message('river.example.com', `Try this one ${tile}`),
		message('coast.example.com', 'Nice')
	]);
	channel.connected = true;
	const viewer = { did: 'did:plc:mikamikamikamikamikamika', handle: 'mika.example.com' };

	onMount(() => {
		Object.assign(window, {
			tileChat: {
				/** Someone writes in the chat. */
				say: (text: string) => channel.receive([message('river.example.com', text)])
			}
		});
	});
</script>

<main
	class="flex h-dvh flex-col bg-base-50 text-base-950 lg:flex-row dark:bg-base-925 dark:text-base-50"
>
	<div class="min-w-0 shrink-0 lg:flex-1">
		<div class="aspect-video w-full bg-black">
			<StreamPlayer src={asset('playground/video/sample.m3u8')} title="Fixture stream" muted />
		</div>
		<div class="p-4 max-lg:hidden">
			<RichText
				text={`Live on Tuesdays. Today's mini-app:\n${tile}`}
				detectLinks
				embeds={[tileLinkEmbed({ host, loadCard, compact: true }), ...defaultLinkEmbeds]}
				by={streamer}
				class="max-w-sm text-sm"
			/>
		</div>
	</div>
	<div
		class="min-h-0 flex-1 border-base-300 max-lg:border-t lg:w-80 lg:flex-none lg:border-l dark:border-base-800"
	>
		<StreamChat {channel} {embeds} {viewer} times={page.url.searchParams.get('times') !== '0'} />
	</div>
</main>
