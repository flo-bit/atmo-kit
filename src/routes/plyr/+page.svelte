<script lang="ts">
	import { onDestroy } from 'svelte';
	import { PlyrCard, PlyrPlayer, readPlyr, parsePlyrLink, type PlyrItem } from '#lib/plyr.js';
	import Button from '#lib/components/Button.svelte';
	import Input from '#lib/components/Input.svelte';
	import { single, second, artist, album, playlist, localAudio } from '../../playground/plyr.js';
	import DocumentTheme from '../../playground/DocumentTheme.svelte';
	const player = new PlyrPlayer({ localAudio, publicPlayback: true });
	let dark = $state(false);
	let url = $state('https://plyr.fm/track/trk_xbtmt2zjwlrfegqvch7fboei.3n44wsrakms2z');
	let result = $state.raw<PlyrItem | string>();
	let loading = $state(false),
		message = $state('');
	let request: AbortController | undefined;
	async function load() {
		request?.abort();
		const { signal } = (request = new AbortController());
		if (player.item?.href || player.embed) player.destroy();
		message = '';
		result = undefined;
		const link = parsePlyrLink(url);
		if (!link) {
			message = 'Enter a plyr.fm track, album, playlist or artist URL.';
			return;
		}
		loading = true;
		try {
			result = await readPlyr(url, signal);
		} catch {
			if (!signal.aborted) {
				message = 'Native preview unavailable.';
				result = link.href;
			}
		} finally {
			if (!signal.aborted) loading = false;
		}
	}
	onDestroy(() => {
		request?.abort();
		player.destroy();
	});
</script>

<svelte:head><title>plyr.fm cards · Atmo Kit</title></svelte:head>
<DocumentTheme {dark} />
<main
	class="atmo zinc pink min-h-dvh bg-base-50 p-4 font-sans text-base-950 sm:p-8 dark:bg-base-950 dark:text-base-50"
>
	<header class="mb-6 flex items-center justify-between">
		<div>
			<h1 class="text-xl font-semibold">plyr.fm cards</h1>
			<p class="text-sm opacity-70">Offline examples with generated tones. One shared player.</p>
		</div>
		<Button size="sm" variant="secondary" onclick={() => (dark = !dark)}
			>{dark ? 'Light' : 'Dark'}</Button
		>
	</header>
	<section aria-label="Tracks" class="samples">
		<div class="tiny"><PlyrCard {player} item={single} variant="artwork" /></div>
		<div><PlyrCard {player} item={second} variant="vinyl" /></div>
		<div><PlyrCard {player} item={single} /></div>
	</section>
	<section aria-label="Collections" class="collections">
		<div><PlyrCard {player} item={album} variant="vinyl" /></div>
		<div><PlyrCard {player} item={playlist} /></div>
		<div><PlyrCard {player} item={artist} variant="artwork" /></div>
	</section>
	<form
		class="mt-8 max-w-2xl"
		onsubmit={(event) => {
			event.preventDefault();
			void load();
		}}
	>
		<label for="url" class="font-semibold">Public plyr.fm link</label>
		<p class="my-2 text-sm opacity-70">
			Load requests metadata and artwork. Some tracks need the plyr.fm player.
		</p>
		<div class="flex gap-2">
			<Input id="url" type="url" bind:value={url} required /><Button type="submit" {loading}
				>Load</Button
			>
		</div>
		{#if message}<p role="status" class="mt-3 text-sm">{message}</p>{/if}
		{#if result}<div class="mt-4 h-96 max-w-lg">
				<PlyrCard {player} item={result} variant="vinyl" artworkConsent />
			</div>{/if}
	</form>
</main>

<style>
	section {
		display: grid;
		gap: 20px;
		margin-top: 20px;
		grid-template-columns: 176px 1.15fr 1fr;
	}
	section > div {
		height: 176px;
		min-width: 0;
	}
	.collections {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.collections > div {
		height: clamp(360px, 32vw, 480px);
	}
	@media (max-width: 900px) {
		section,
		.collections {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.tiny {
			width: 176px;
		}
	}
	@media (max-width: 640px) {
		section,
		.collections {
			grid-template-columns: 1fr;
		}
		.tiny {
			width: 176px;
		}
		.collections > div {
			height: 390px;
		}
	}
</style>
