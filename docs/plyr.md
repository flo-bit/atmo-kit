# plyr.fm cards

Compare `/plyr` locally or open `/components/PlyrCard`. The examples use generated local tones. The URL form contacts plyr.fm only on Load.

```svelte
<script lang="ts">
	import { onDestroy } from 'svelte';
	import { PlyrCard, PlyrPlayer, readPlyr, type PlyrItem } from '@atmo-dev/kit/plyr';
	let { href }: { href: string } = $props();
	const player = new PlyrPlayer({ publicPlayback: true });
	let item = $state.raw<PlyrItem | string>();
	let request: AbortController | undefined;
	async function load() {
		request?.abort();
		const { signal } = (request = new AbortController());
		try {
			item = await readPlyr(href, signal);
		} catch {
			if (!signal.aborted) item = href;
		}
	}
	onDestroy(() => {
		request?.abort();
		player.destroy();
	});
</script>

{#if item}
	<div class="h-96"><PlyrCard {player} {item} variant="vinyl" artworkConsent /></div>
{:else}
	<button onclick={load}>Load music from plyr.fm</button>
{/if}
```

Create **one** `PlyrPlayer` at the page or layout that owns playback, not inside each repeated card. Pass it down or use app context. Keep the same `PlyrItem` object for mirrors of a queue. The player outlives the expanded Kit modal. Call `destroy()` when leaving the host or revoking consent. Reset the item and cancel pending reads on link changes. `player.toggle(item, index)`, `shuffle(item)` and `seek(seconds)` are for explicit user actions. `item`, `index`, `position`, `duration` (seconds) and `status` are reactive. Starting another queue releases the old element. The last track stops; a failed track does not silently skip.

- `PlyrCard` takes `player`, `item: PlyrItem | string`, `variant?: 'compact' | 'artwork' | 'vinyl'` and `artworkConsent?: boolean`. Give the container a height (at least 136px, 360px or more for lists). Short cards expose tracks through Expand. Use Kit theme CSS and classes as usual.
- `@atmo-dev/kit/plyr-data` exports `parsePlyrLink(input)`, `readPlyr(input, signal?)`, `PlyrLink`, `PlyrItem` and `PlyrTrack` without UI dependencies. `@atmo-dev/kit/plyr` re-exports these alongside `PlyrCard`, `PlyrCardProps`, `PlyrPlayer` and `PlyrPolicy`. Reads are uncached, credential-free GETs to `api.plyr.fm` only. Apps own consent, filtering, retries, rate limits and data lifetime. Read errors reject; use the original validated link for fallback. Only supply trusted app items or adapter output, never deserialize an authored object as a player item.
- Public reads cover current short track, album and playlist ids, numeric legacy track ids, and `/u/{actor}` (first 20 artist tracks, not a complete discography). Only listed, public, unlabelled tracks with no gate or space are included. Empty results are possible. Membership order follows the provider. Artwork from `images.plyr.fm` or `media.plyr.fm` waits for `artworkConsent` or playback; missing or unsupported art uses a placeholder. No waveform or play-count simulation.
- Native playback is off by default. Enable `publicPlayback` only where permitted. On Play, Kit asks `getPlayback` for the same track revision. Modern delivery uses verified audio from `media.plyr.fm`. No direct blob fallback, download, account, listener ID, write or play receipt. `localAudio?: (track: PlyrTrack) => Blob` is for app-owned fixtures without provider links. Never pass it remote media. The service's [terms](https://plyr.fm/terms) do not license uploaded music for redistribution.
- Legacy `authored_record` delivery is **unverified**. This describes byte integrity, not permission to listen. Kit requires the public, listed, ungated catalog checks plus a matching track ID, record URI and CID, anonymous granted authorization, available status and no space. It accepts only `https://audio.plyr.fm/audio/<16 lowercase hex digits>.<extension>` with matching WAV, MP3, M4A, Ogg or FLAC format or MIME type. No credentials, ports, query strings, fragments, other hosts or direct PDS reads. Browser media support and CORS still apply.
- When the authored delivery is unsupported, `player.providerOnly` is true and the native transport stays idle. The card offers the official player instead of retrying the same URL. Legacy track pages keep their numeric alias for Open on plyr.fm; the embed uses the resolved track ID. Loading the frame requires a separate click and does not request autoplay.
- A URL string, disabled native policy, unsupported delivery or legacy collection offers a click-to-load provider frame where supported, otherwise a link. Older links may no longer resolve. The frame is independent: plyr.fm controls its own network requests, accounting and transport. Starting another card removes it; it cannot mirror progress or survive unmount. If your policy prohibits loading provider frames, render a plain link instead of `PlyrCard`. Disabling native playback does not disable the frame option. CSP may need `connect-src https://api.plyr.fm`, `img-src https://images.plyr.fm https://media.plyr.fm`, `media-src https://media.plyr.fm https://audio.plyr.fm` and `frame-src https://plyr.fm` (plus `blob:` media for local tones).

The [XRPC methods](https://docs.plyr.fm/developers/xrpc/) are explicitly unstable. See the [query lexicons](https://github.com/zzstoatzz/plyr.fm/tree/main/next/backend/lexicons/unspecced), [record ids](https://github.com/zzstoatzz/plyr.fm/blob/main/next/core/src/record-ids.ts) and [provider client](https://github.com/zzstoatzz/plyr.fm/blob/main/next/core/src/api.ts).
