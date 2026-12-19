# Mini-apps (DASL web tiles)

A [web tile](https://dasl.ing/tiles.html) is a small self-contained app: an `ing.dasl.masl`
record in its author's repository, with every file a blob on the author's PDS. `TilePlayer`
shows a tile's card and, after a click, runs the tile in a sandboxed frame with
[`@dasl/tile-loader`](https://www.npmjs.com/package/@dasl/tile-loader).

| Import                     | Contents                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `@atmo-dev/kit/tiles-data` | Pointer parsing, sizing rules, the run cap, browser support, `loadTileCard`. No UI |
| `@atmo-dev/kit/tiles`      | The same, plus `TilePlayer`, `createTileHost` and `tileLinkEmbed`                  |

Neither is in the main entry, and the loader itself is imported only when someone first
starts a tile, so apps that never run a tile do not ship it.

The app owns: finding the pointer (in a post, a list, a page), the author's handle and profile
link, moderation, and which loading server to use. Kit owns everything from the card to the
running frame.

## Use

```svelte
<script lang="ts">
	import { TilePlayer, createTileHost, parseTilePointer } from '@atmo-dev/kit/tiles';

	// Once for the app: one loader, one count of running tiles.
	const host = createTileHost({ loadDomain: 'load.webtil.es', maxRunning: 2 });

	let { post, author, verdict } = $props();
	// mu writes the pointer into a post's link card as `external.tile = { uri, cid }`.
	const pointer = $derived(parseTilePointer(post.record.embed?.external?.tile));
</script>

{#if pointer}
	<TilePlayer
		{pointer}
		{host}
		title={post.embed.external.title}
		description={post.embed.external.description}
		image={post.embed.external.thumb}
		author={{ did: author.did, handle: author.handle, href: `/profile/${author.handle}` }}
		playable={verdict.playable}
		reason={verdict.reason}
		warning={verdict.warning}
		chrome={80}
	/>
{/if}
```

| Prop                            | Purpose                                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pointer`                       | Which tile, from `parseTilePointer`. Its DID is the account loaded from and named                                                                 |
| `title`, `description`, `image` | The card: the **post's** words and picture, which need not be the tile author's. Nothing of the tile is fetched for it                            |
| `author`                        | `{ did, handle?, href? }` for the author line; ignored unless `did` is the pointer's. `href` is a path                                            |
| `playable`, `reason`            | The app's moderation verdict. `false` leaves the card without a way to start it, with `reason` under it                                           |
| `warning`                       | A content warning: the picture is covered until "Show", which takes one more click before Play                                                    |
| `presentation`                  | `'inline'` (default) or `'fullscreen'`: where a tile opens                                                                                        |
| `compact`                       | The small card for tight places (see "In a chat, a description or a comment"). Opens over the page                                                |
| `allowFullscreen`               | `false` keeps every tile in place and hides the expand button                                                                                     |
| `chrome`                        | Height of the app's own bars in pixels. A tile in place is at most the window's height less this                                                  |
| `top`                           | Height of what the app keeps at the top of the window, in pixels or as a CSS length. The bar of a tile in place stops there when the page scrolls |
| `pin`                           | Refuse a tile whose record is not the one the pointer's CID names. Off: it runs, and its bar says "republished since posted"                      |
| `host`                          | From `createTileHost`; `defaultTileHost()` unless given                                                                                           |
| `support`                       | Override browser detection (`tileSupport()`), for tests                                                                                           |
| `theme`                         | What a running tile is told of the page's theme (see "The theme"). Read from the page unless given; given keys win; `false` sends no theme        |
| `dataRequest`                   | One optional request on tp-data. See "Requesting data".                                                                                           |
| `onplay`, `onstop`              | Called when a tile starts and when it stops, whatever stopped it                                                                                  |

`createTileHost(options)`:

| Option             | Default          | Purpose                                                                        |
| ------------------ | ---------------- | ------------------------------------------------------------------------------ |
| `loadDomain`       | `load.webtil.es` | The loading server: a host, or a full origin when not https on 443             |
| `maxRunning`       | 2                | Tiles running at once. Starting another stops the one longest out of view      |
| `closeAfter`       | 3000 ms          | How long a running tile may be scrolled out of view                            |
| `closeAfterHidden` | 30000 ms         | How long one may run in a tab that is not shown, in Chromium (see below)       |
| `startDeadline`    | 20000 ms         | How long a tile gets to start before it is reported as failed                  |
| `scrollGuard`      | `'undo'`         | What is done about a tile that scrolls the page: `'undo'`, `'gate'` or `false` |

Only with `network: 'standard'`, `atFetch?: typeof fetch` supplies a trusted transport for
AT resolution, records and blobs. It does not affect the dock or memory previews. Kit passes
`credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `redirect: 'error'` and the loader's abort
signal on every request. Honor these options and validate any alternate asset destination
independently. Never pass an authenticated fetch. The loader still checks
record pins, blob CIDs and size limits.

`host.stopAll()` stops every running tile: call it when the app navigates, so that nothing
keeps running or sounding under the next screen. See "The history" below for what a
navigation leaves behind.

## Connected tiles (opt in)

`@atmo-dev/kit/tiles` exports `TILE_ATPROTO_VERSION = 1`, `TileAtproto`, `TileWrite` and
`TileNetwork`. Leave `atproto` off to disable the protocol regardless of network policy. Never
mount an older player expecting these props to enforce isolation. Keep a native view available.

```svelte
<script lang="ts">
	import {
		TilePlayer,
		createTileHost,
		parseTilePointer,
		type TileAtproto
	} from '@atmo-dev/kit/tiles';

	let { pageRef, publisher, record, cid, value, showNative } = $props();
	const host = createTileHost({ loadDomain: 'load.atmotiles.party', network: 'standard' });
	const pointer = $derived(parseTilePointer(pageRef));
	const atproto: TileAtproto = $derived({
		network: 'standard',
		access: 'context',
		params: { record, cid, value }
	});
</script>

{#if pointer?.cid && pointer.did === publisher}
	<TilePlayer {pointer} {host} {atproto} pin autoplay onerror={showNative} onstop={showNative} />
{/if}
```

`autoplay` starts once on mount unless blocked or covered. It is off by default. `onerror`
receives a plain message on launch or runtime failure. `onstop` still runs after a failed
start that reached the running state. Connected tiles always require a pinned record, including
an exact URL and CID match after loading. The app checks who may publish the page.

For a custom page occupying the whole route, use
`<TilePlayer viewport {pointer} {host} {atproto} onerror={showNative} onstop={showNative} />`.
`viewport` requires a pinned, playable connected tile without an outstanding content warning.
It starts on mount and fills the dynamic viewport without a poster, header, buttons, padding,
loading message, aspect ratio or browser fullscreen request. The frame owns scrolling. The app
should render it without other page UI or a transformed ancestor, and provide a native fallback
for failures. A write requires recent user activation and Kit's confirmation outside the tile.

`onready?: () => void` fires once per `TilePlayer` viewport mount after the loader reports
load and Kit sends the first tp-atproto context. It does not guarantee a paint or image load.
Repeated handshakes and resumed frames do not fire it again. Check `TILE_VIEWPORT_READY_VERSION`
(`1` from `@atmo-dev/kit/tiles`) when supporting older players.

Hiding the tab dismisses any pending prompt. A hidden viewport can release its frame after the
host timeout, immediately if still loading. Returning reloads the same pin with fresh context
and no replay of requests or approvals. These pauses do not fire `onstop` or another `onplay`.
An explicit stop, navigation, permission change that invalidates the run or actual failure still
ends the page. A write already submitted may finish; refresh authoritative state in the app.

**Network policy is separate from permissions.** Without `network`, playback retains the
ordinary loader and link prompt, and connected players refuse to start. Both policies require an
explicit trusted HTTPS `loadDomain` on a separate origin. The loader uses fresh random origins.
Kit requests credentialless frames, disables forms and does not open links for the tile.

- `standard` uses the ordinary DASL runtime with `/.well-known/web-tiles/atproto.js` on tile
  origins, without a custom profile or capability probe. This is **not network isolation**.
  Use it for public events unless you explicitly trust a private event author as described below.
  The loader contacts the service and public repository infrastructure. Assume anything sent
  to the tile can leave the frame. By default Kit rejects explicit private visibility and Space
  bindings, but cannot infer whether arbitrary JSON is private.
- `none` also requires the app's `verifyIsolation(origin)` to resolve `true` based on independent
  enforcement covering the tile and its frames for the whole run. No such enforcement is built
  into Kit. Without it, refuse isolated playback. Never return a constant or infer isolation from
  browser detection or a bridge refusal. Custom `TileHost` implementations are trusted to
  perform the same checks. Host and player network policies must match.

**Data policy.** The app supplies only JSON safe to send in `params`. The tile declares
`protocols.atproto` in its manifest, registers a context handler and calls `listen()` in the
standard module. Kit sends the publisher DID, not a visitor identity or credentials. A successful
put normally returns the standard record URI (which includes the writer DID) and CID. Replace the prop
object to send a new context and revoke pending approvals. Account, resource, Space, host or
pointer changes stop playback. Stop all runs before navigating. No handshake within 20 seconds
is a failure.

Kit matches the scope strings below exactly, including parameter order. Reordered actions,
extra parameters and equivalent encodings do not grant access.

- `access: 'context'` sends params only by default. All three modes may independently offer
  [one presentation image](#offer-one-presentation-image).
- `'read'` permits only `getRecord` for one configured `read: {repo, collection, rkey, get}`.
  The manifest must match `repo:app.example.note?action=read&repos=author&rkey=self` (or a
  literal DID instead of `author`). `get(signal)` returns `{uri,cid,value}`. Verify provenance,
  version and visibility in the app. No listing, arbitrary XRPC or implied blob access.
- `'write'` optionally allows the same read and requires `account` (authenticated DID) and
  `write: {collection, rkey, describe, commit}` for writes. Declare
  `repo:community.lexicon.calendar.rsvp?action=create&action=update&action=delete`. Both create
  and update are required for `putRecord`; omit either the pair or delete if not needed.
  The host chooses the exact key. No tile-chosen repo, swap conditions or blob uploads.
- For a Space use `none` unless explicitly opting into the [trusted event exception](#trust-a-private-event-author-instead-of-requiring-network-isolation).
  Set `params.space` and the same `space` on every target. Bind only the
  authenticated account's own records. Use
  `space:community.lexicon.calendar.collection?authority=*&collection=community.lexicon.calendar.rsvp&action=create&action=update&action=delete`
  for writes, or `space:community.lexicon.calendar.collection?authority=*&action=read_self`
  for a read. The wildcard binds to that one Space, not every authority. No public fallback.

`describe(request)` must validate the whole operation, including subject, status, extra fields
and ownership. Return `null` to refuse, a specific plain-text prompt, or a structured
`TileWriteDescription` (`TILE_WRITE_CONFIRMATION_VERSION = 1` from `@atmo-dev/kit/tiles`):

```ts
return {
	title: 'Are you going?',
	subject: event.name,
	message: '',
	confirmLabel: 'I’m going',
	cancelLabel: 'Not now',
	accountHandle: viewer.handle
};
```

The host supplies all copy, never the tile. Use `message: ''` for no explanation. Kit renders
plain text and adds Public or the actual Space, so omit visibility from the prompt. Only pass
`accountHandle` when verified for the current authenticated DID. Without a usable handle Kit
shows the DID. Kit calls `describe` again after confirmation and refuses if any field changed.

`commit(request, signal)` must enforce the same checks with the
current authenticated account and appropriate grants on the server. Construct records there;
do not forward arbitrary tile data. Return `{uri,cid}` for put or nothing for delete. Respect
abort signals. Stopping cannot undo a write already submitted. Per run Kit accepts 64 unique
IDs across requests and access requests, one operation plus one image load at a time and six prompts total.
Declared permissions are not OAuth grants; the app must supply adapters only when authorized.

### Offer one presentation image

Check `TILE_CONTEXT_BLOB_VERSION === 1` from `@atmo-dev/kit/tiles`. Supply a `TileContextBlob`
as `atproto.blob` only for an image you want this pinned tile to receive. For example, with
`params.value.media` containing the selected `{ content }`:

```ts
const blob: TileContextBlob = {
	uri: params.record,
	recordCid: params.cid,
	cid: content.ref.$link,
	mimeType: content.mimeType,
	size: content.size,
	get: (signal) => loadVerifiedCover(signal)
};
```

Declare `repo:community.lexicon.calendar.event?action=read` in `protocols.atproto.scopes`
(substitute the projection's `$type` for another collection). For a public `at://` record,
Kit also accepts the exact repo and key form above. A declaration is a ceiling, not a grant.
Kit reports the matching declaration as `ready` in `describe.scopes` for the image, even
signed out. It does not enable `getRecord`, add an OAuth scope or bind a Space. A `blob:`
permission is for uploads, not downloads.

For the [trusted private event](#trust-a-private-event-author-instead-of-requiring-network-isolation)
only, this is a Kit presentation extension: the same collection declaration signals support
for the host-supplied image. A public repo scope cannot grant private reads. The host must
separately authorize sharing the exact image with the trusted publisher for this preview.
This is not `read_self`, which only covers the visitor's own records. No other Space
images are served. Assume the tile can disclose the entire original file including embedded
metadata. Never put private download URLs, credentials or invitation data in the projection.

The app verifies source, access and record version again in `get(signal)`, caps the download,
and returns a `Blob` of the declared type. Kit checks the exact record URI, DAG-CBOR CID and
`{ $type: 'blob', ref: { $link: cid }, mimeType, size }` within the serialized `params.value`
(up to 16 levels deep). It checks size (1 byte to 5 MiB), raster type (JPEG, PNG, GIF, WebP or
AVIF), browser decode and raw SHA-256 CID before replying. Replace the policy to revoke or
refresh it. Loads time out after 12 seconds; at most eight start per frame.

The tile calls `getBlob({ uri: params.record, cid: content.ref.$link })`. Use the returned
`value` as a `Blob` only for `result: 'ready'` in the same context revision. Revoke object
URLs on replacement and teardown. Keep fallback artwork for missing, denied or failed loads.

### Trust a private event author instead of requiring network isolation

This exception is off by default. Check `TILE_TRUSTED_EVENT_VERSION === 1` from
`@atmo-dev/kit/tiles` before mounting or fall back to the native view. On a `standard` host,
set `atproto.trustedEventAuthor` to the **host-verified** event author DID, never a tile parameter.
The app must verify access, the source URI and CID, and the event's pinned tile reference. Kit
checks the loaded tile URL and CID against the pin. The Space authority and event writer must
match that DID. By default the tile must also come from that author's repository.

For a preset published by someone else, also require `TILE_TRUSTED_PUBLISHER_VERSION === 1`
from `@atmo-dev/kit/tiles`. Only after checking the pinned publisher DID against your app's
allowlist, set `atproto.trustedTilePublisher` to that exact DID. Never substitute another tile
or take this grant from event or tile data. `context.author` remains the tile publisher;
`trustedEventAuthor` remains the event host. Changing either trust field stops the player.
This trusts the template code and loading service with the supplied details. It does not
isolate the network or change the `none` policy.

Use `access: 'context'` and only these `params`:

- `space`: `at:space/{did}/community.lexicon.calendar.collection/{key}`.
- `record`: `{space}/{did}/community.lexicon.calendar.event/{key}` and `cid`: the event record CID.
- `value`: a host-selected projection with `$type: 'community.lexicon.calendar.event'`. If supplied,
  `visibility` on params or value must be `private`. Kit does not sanitize the projection. Never
  include viewer or guest identities, invitation credentials, private URLs or session data.
- Optional `rsvpRkey` (the same key) and `rsvp` (`null` or `{rkey, status}` for that key with
  `going` or `interested`). Without `account`, omit `rsvp` or set it to `null`. For guest sign-in
  use the exact Space write scope shown above.

No record reads are allowed. For an authorized member, `access: 'write'` requires `account` and the
same Space and key on a `community.lexicon.calendar.rsvp` write adapter. A put must name the
exact event URI and CID in `subject`. Keep the confirmation, validation and live server checks
above, including current membership and ownership on cancellation. The adapter still returns
a strong ref for a put. Kit verifies the address but sends only `ready` without a value to the
tile, because the URI would identify the viewer. Use refreshed context for the saved answer;
templates that require a returned strong ref are not compatible with this mode.

### Offer sign-in from a tile

For an eligible signed-out visitor, the app can set `access: 'context'`, omit `account` and add
`signIn: { scope, prompt }`. Use a single host-chosen scope exactly as declared in the manifest.
Only that declaration appears as `not-signed-in` in `context.describe.scopes`. This is a
literal string match, not a permission parser: no narrowing, action reordering, keyword
substitution or wildcard expansion. Without this option a context-only player offers no sign-in.

In the tile, show the action only for that state and call `await api.requestAccess([scope])`
from its click handler. Omitting the list, adding other scopes or sending extra parameters
cannot open a prompt. Kit checks page visibility and recent user activation as for viewport
writes. The app's `prompt(signal)` opens its own sign-in UI and resolves to `'declined'` on
dismissal or `'deferred'` if not prompting now. Close it on abort (hidden page, policy change,
teardown or two-minute timeout). An aborted or failed prompt returns `'deferred'` if the
channel is still open.

The player defers requests while a prompt is open and for six seconds after it settles or
aborts, including across viewport resume. The browser and dock report recent activation,
not a unique gesture, so even a genuine second click during that interval is deferred.
Let the visitor retry with a new click after the cooldown. Do not retry automatically.

Kit never returns `granted` or runs OAuth. The app owns the return location and credentials.
After sign-in, start a new authenticated player with the appropriate policy. Do not replay
any action: writes still require a separate request and confirmation.

## Unpublished invitation folders

`await mountTilePreview(container, options)` from `@atmo-dev/kit/tiles` mounts a validated
invitation folder in an inert DASL frame that fills the container. Supply the app's trusted
`loadDomain`, `name`, `scopes`, and `files` with canonical local `url` (`/` for the HTML
entry), MIME `type` and `Uint8Array` `bytes`. No pointer, publication or author is inferred.

Use `atproto: { network: 'standard', access: 'context', params: { record, cid, value }, blob? }`.
Project only display text, location, accent and the selected cover into the calendar event
`value`. Never pass a raw record, account, guest state, credentials or other grants. For a
private event include `params.space` and `atproto.trustedEventAuthor` to verify the **event**
source only. The folder is untrusted and may have network access. Obtain explicit consent for
that folder to receive this presentation and the original cover **before** mounting it.
Only public previews accept `dataRequest`; validate the first reply as untrusted input.

Handle both startup rejection and `onerror` with a static fallback. Pass an `AbortSignal` as
`signal` and abort on replacement, access or context changes, navigation and unmount. Aborting
or calling the returned disposer removes the frame, revokes callbacks and starts origin cleanup.

## Requesting data

`TILE_DATA_REQUEST_VERSION === 1` from `@atmo-dev/kit/tiles` indicates support. Pass
`dataRequest={request}` with one **stable object** (`{ payload, onPayload }`) for the lifetime
of a keyed player. Use a fresh key and request ID for each new request. Send only structured-cloneable
values (not reactive proxies) that the tile may see. This does not grant any access to
records or change the tile's network policy.

Kit sends the payload on the first tp-data `ready`, after the optional theme. Repeated
`ready` messages still get the theme, not a second request. `theme={false}` only suppresses
the theme. Without `dataRequest`, the player ignores incoming data as before.

`onPayload(value: unknown)` receives subsequent tp-data payloads from that frame, not the
protocol event. Treat all of them as untrusted: check the response kind, request ID, fields
and size, ignore duplicates, and set a deadline in the app. A tile may never listen or reply.
Replacing the request or stopping the player cancels delivery. Guard your own asynchronous
work against stale results too. Send failures or callback errors stop the current player
through `onerror`; remount to retry.

## The theme

A tile is told the page's theme over [tp-data](https://dasl.ing/tp-data.html), the tiles
protocol for data, as soon as it calls `listen()` and again whenever the theme changes. A tile
that never listens is told nothing and runs as it did. The payload is `{ theme }`:

| Key          | Value                                                      |
| ------------ | ---------------------------------------------------------- |
| `scheme`     | `'light'` or `'dark'`: what the page shows around the tile |
| `accent`     | The page's accent, `--accent-500`, as `#rrggbb`            |
| `base`       | The page's neutral, `--base-500`, as `#rrggbb`             |
| `background` | What the tile sits on, as `#rrggbb`                        |
| `foreground` | Text on that background, as `#rrggbb`                      |

Every key but `scheme` may be missing. The player reads them where the tile runs: Kit's
`light`/`dark` classes (or the browser's preference without one), the `--accent-*` and
`--base-*` ramps, and the colours of the box the tile is in. It sends them again when the
`class`, `style` or `data-theme` of `<html>` or `<body>` changes, when the browser's
preference changes, and when the tile goes over the page and back. An app with a theme of its
own passes `theme={{ scheme, accent }}`: what it gives replaces what is read.

A tile reads it with the runtime's own `data.js`:

```js
const apply = ({ scheme, accent, background, foreground }) => {
	const root = document.documentElement.style;
	root.colorScheme = scheme;
	if (accent) root.setProperty('--accent', accent);
	if (background) root.setProperty('--bg', background);
	if (foreground) root.setProperty('--fg', foreground);
};
try {
	const { addDataHandler, listen } = await import('/.well-known/web-tiles/data.js');
	addDataHandler((payload) => payload?.theme && apply(payload.theme));
	listen();
} catch {
	// Not in a runtime that speaks tp-data: the browser's preference stands.
}
```

Setting `color-scheme` on the tile's own root is what makes `light-dark()`, form controls and
scroll bars follow. `prefers-color-scheme` inside the tile stays the browser's: the frame is
nested two origins deep in the runtime, and Chrome does not pass a host's `color-scheme` that
far down (Firefox and Safari do). Keep the browser's preference as the fallback for hosts that send nothing.

`theme` is Kit's convention on tp-data, not part of the tiles spec: other hosts send nothing,
or data of their own. A tile that takes other data checks for `payload.theme`.

## A line that is a tile

`tileLinkEmbed` shows a line that is nothing but a tile's at-URI as a `TilePlayer`, in
`RichText` and in `RichTextEditor`, loaded ahead on the server like other link embeds.

`loadCard` runs on the server (`loadLinkEmbedData`) and, whenever nothing was loaded ahead, in
the browser: in the editor, after client-side navigation, and always in a chat. Never call
`loadTileCard` there: every reader's browser would contact the author's DID host and PDS, so
whoever posts a tile link from a server of their own could log the address of everyone who
sees it (in a live chat, every viewer, the moment the message arrives). Serve the card from the
app instead, and ask it with `tileCardFrom`:

```ts
// src/routes/api/tile-card/+server.ts: the card, cached, with the app's verdict
import { json } from '@sveltejs/kit';
import { loadTileCard, parseTilePointer } from '@atmo-dev/kit/tiles-data';

export async function GET({ url, fetch }) {
	const pointer = parseTilePointer(url.searchParams.get('uri'));
	if (!pointer) return json(null, { status: 400 });
	// The app's own cache, e.g. KV or the Cache API, keyed by pointer.uri.
	const card = await cached(pointer.uri, () => loadTileCard(pointer, { fetch }));
	return json(card && { ...card, ...moderation(pointer.did) });
}
```

```ts
// src/lib/link-embeds.ts: the same list for the layout, +page.ts and +page.server.ts
import { defaultLinkEmbeds } from '@atmo-dev/kit';
import { createTileHost, tileCardFrom, tileLinkEmbed } from '@atmo-dev/kit/tiles';

export const tileHost = createTileHost();
export const linkEmbeds = [
	tileLinkEmbed({
		host: tileHost,
		// `/api/tile-card?uri=…`: a card, or null (or 400/404) for no such tile.
		loadCard: tileCardFrom('/api/tile-card'),
		authorHref: (did, handle) => `/profile/${handle ?? did}`,
		top: 64
	}),
	...defaultLinkEmbeds
];
```

On the server, `loadLinkEmbedData(content, linkEmbeds, { fetch })` with the request's `fetch`
reaches the endpoint without a network round trip. Pass `by`, the text's writer, as to
`RichText`: the verdict is asked there too (see "Moderation").

| Option                                                     | Purpose                                                                                                                                                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadCard(pointer, { fetch, signal })`                     | The card: `{ title?, description?, image?, author?: { did, handle? }, playable?, reason?, warning? }`, or null for no such tile                                                                                                 |
| `verdict(pointer, card, { by })`                           | `{ playable?, reason?, warning?, pending?, hidden? }` by `pointer.did` and `by`, wherever the card renders (server and browser). Either it or the card can block; its `reason` and `warning` come first. See "Moderation" below |
| `authorHref(did, handle?)`                                 | The author line's link, a path in the app                                                                                                                                                                                       |
| `compact`                                                  | Always the small card. A chat (`StreamChat`) asks for it itself                                                                                                                                                                 |
| `host`, `presentation`, `allowFullscreen`, `chrome`, `top` | As for `TilePlayer`                                                                                                                                                                                                             |

Only `at://<did>/ing.dasl.masl/<rkey>` matches (`parseTilePointer`): an at-URI with a handle
stays text. Without `loadCard` the card shows "Mini-app" and the author's DID; with it, the
line stays text until the card has loaded (a compact card keeps its room instead, empty), and
when `loadCard` resolves to null or fails. The tile
itself still waits for Play: the embed loads its card when shown, so `loadLinkEmbedData` loads
cards ahead, but nothing of the tile. The embed has `requests: 'app'`: the card comes from
the app, so `clickToLoad` puts no load button before it (Play is the click) and only leaves out
its picture, which comes from an image CDN.

A record key may contain `.`, `_` and `~`. A full stop at the end of the line is part of the
at-URI, so `at://…/3n3p2o7y7g22o.` names another record, which is not found, and the line stays
text. Markdown reads `_a_` and `~~a~~` in a record key as formatting; tile record keys are TIDs,
which have neither.

`loadTileCard(pointer, { fetch, signal, timeout })` from `@atmo-dev/kit/tiles-data` reads a
card from the tile's own record: it resolves the DID (`plc.directory`, or `did:web` on a public
HTTPS host), reads the record from the author's PDS, and takes the manifest's `name`,
`description`, first screenshot or icon (through Bluesky's image CDN; `image(did, cid)` to
change that) and the handle from the AppView (`handle: false` to skip it). It follows no
redirects, reads at most 1 MB a response and gives up after `timeout` (3 s). It only contacts
public HTTPS hosts by name, not IP addresses, ports, `localhost` or other local names, but a
public name can still lead to a private address: outside Cloudflare Workers, run it where the
server cannot reach internal services. It does not moderate.

## In a chat, a description or a comment

Where space is tight a tile is a small card: its picture, its name and its author on one row,
56 pixels high. Nothing runs before the click, which opens the tile over the page, as
`presentation="fullscreen"` does. The card stays where it is meanwhile, so nothing around it
moves, and Stop, Escape or Back puts the keyboard back on it. The page underneath goes on: a
stream keeps playing and its chat keeps taking messages.

In `StreamChat` a tile is always this card. Two lines give a chat tile cards:

```ts
const embeds = [
	tileLinkEmbed({ host: tileHost, loadCard: tileCardFrom('/api/tile-card'), verdict }),
	...defaultLinkEmbeds
];
```

```svelte
<StreamChat {channel} {embeds} />
```

Or put the embed in `setLinkEmbeds`, which the chat uses when it is given no `embeds`. An
at-URI in a message (`at://<did>/ing.dasl.masl/<rkey>`, written as a word) gets a card under
the message: one for each, at most three, besides the message's first link. It is left out of
the text where it ends it. While a card loads, its room is kept, so the chat does not jump.
Only embeds with a compact form take at-URIs from a chat message; other embeds with
`matchAtUri` (a post's card, a full-size tile line) are left to articles.

Every viewer asks for every card as soon as a message arrives, so `loadCard` must ask the app's
own server (`tileCardFrom`, above), never the tile author's. Without a `verdict`, every
chatter's tile link is a playable card with the tile's name, picture and author, moderated only
by what the card itself says and by the chat's moderation of whole messages.

In descriptions and comments, pass `compact: true` and say who wrote the text:

```svelte
<RichText
	text={video.record.description}
	facets={video.record.descriptionFacets}
	detectLinks
	embeds={[
		tileLinkEmbed({ compact: true, host: tileHost, loadCard, verdict }),
		...defaultLinkEmbeds
	]}
	by={video.author.did}
/>
```

A tile at-URI alone on its line becomes the card. `<TilePlayer compact />` is the same card for
an app that finds its tiles itself.

### Moderation

`verdict(pointer, card, { by })` is asked about every card, with `by` the DID of whoever wrote
the link: a chat message's sender, which `StreamChat` gives, or `RichText`'s `by`. It runs
inside the card, so it can read the app's own state, and it is asked again when that changes.
It is asked first with no card: `loadCard` is only called once it is neither pending nor hidden,
so no card is asked for a tile that will not be shown. The same holds ahead of time:
`loadLinkEmbedData(…, { by })` asks the verdict, with no card, and leaves a pending or hidden
tile's card to the browser. A verdict that throws counts as hidden.

| The verdict                   | The card                                                        |
| ----------------------------- | --------------------------------------------------------------- |
| `{ pending: true }`           | Not known yet: a compact card's room, nothing of the tile       |
| `{ hidden: true }`            | The link as written: for hiding labels, and lookups that failed |
| `{ warning }`                 | Covered: the reason, and Show                                   |
| `{ playable: false, reason }` | The card, which cannot be started, with the reason              |
| `{}` or nothing               | The card                                                        |

```ts
// The app's moderation by account, as reactive state: undefined while it is looked up,
// null when the lookup failed.
verdict: (pointer, _card, { by }) => {
	const writer = by ? accounts[by] : {};
	const owner = accounts[pointer.did];
	if (writer === undefined || owner === undefined) return { pending: true };
	if (!writer || !owner || writer.hide || owner.hide) return { hidden: true };
	return { warning: writer.warn ?? owner.warn };
};
```

A verdict that turns pending or hidden while the tile runs stops it, as a block does: while an
account is checked again, keep answering with what was known. A chat message that is hidden,
deleted or banned (also with `channel.banLocally`) takes its card with it and stops its tile, if
one runs; so does a message pushed out of the chat by 500 newer ones. A card that failed to load, a tile that is gone (`loadCard` resolves to null) and, for the
compact card, a browser that cannot run tiles at all: the link as written, never a card.

## What it guarantees

- **Nothing runs without a click.** The card is a picture and text the app passed in. The
  loader, the record and the tile's files are fetched only after Play; an app that builds the
  card from the record (`loadTileCard`) reads the record itself, on its server.
- **The author is resolved once.** `parseTilePointer` accepts only `at://<did>/ing.dasl.masl/<rkey>`
  with a `did:plc` or a `did:web` on a bare host: no handles, no query. The DID in the pointer
  is the one the label names and the one the loader is given; the player also checks that the
  loaded tile's address is that DID's. Do your moderation and profile lookup by `pointer.did`.
- **The library's loader, unchanged.** `ATTileLoader` fetches the record and blobs from the
  author's PDS, checks every blob against its CID, and keeps its size limits (10 MiB a file,
  25 MiB a tile), timeouts and no-redirect rule. By default there is no proxy. An app
  supplying `atFetch` is responsible for transport safety as described above.
- **Whose words are whose.** A post can point at someone else's tile under a title and
  picture of the poster's choosing. The card shows those as the post's, with "Runs a mini-app
  by @author" set apart beneath them, and its Play button is named "Play mini-app by @author".
  Once the tile has loaded, the bar, the dialog's label and the frame's title name it by the
  `name` in its own manifest (one line, 60 characters at most), never by the post's title.
  For a line that is only a tile's at-URI there is no post around it: with `loadTileCard`
  the card's words and picture come from the tile's own record, the author's own, and can
  be shown as its title.
- **A visible boundary.** A running tile sits inside a border with a bar that says "Mini-app by
  @author" (linking to `author.href`) and has a stop button. Over the page, the same bar stays
  at the top.
- **Links go through a prompt.** A tile can open nothing. A link out is a request over the link
  protocol: refused unless the user has just pressed or typed inside that tile, then shown in
  the loader's own prompt with the host and the whole address, which opens it in a new tab
  with no opener.
- **Keyboard.** The frame is out of the tab order. In its place is a stop that says "Use the
  keyboard in …" (Enter, then Tab, goes in). One press or tap into a tile gives it the keyboard
  too, also where the page's layer was over it: the press that picks the tile takes the
  keyboard in with it. A tile that takes the keyboard by itself has it given back, and one that
  keeps trying (three times in ten seconds) is stopped, `focus()` calls right after a press of
  the user's in the tile included: listen for keys on `window` instead. The bar's buttons are
  always reachable.
- **Press to use, in place.** A tile in a post takes input once started. A press elsewhere
  on the page, Escape, or the tile leaving the view puts a layer of the page's own back over
  it, so that a wheel or a finger crossing it scrolls the page; a press on it picks the tile
  again. Over the page there is no such layer.
- **A tile cannot move the page.** A tile can scroll the page it is in, by asking for
  something of its own to be brought into view. The loader's scroll guard is on
  (`scrollGuard: 'undo'`): such a move is taken back before it is painted, presses are kept off
  what an unexplained move slid under the pointer, and a tile that pulls the page back against
  the user three times in ten seconds is stopped ("Stopped: it kept moving the page."). While a
  tile runs, the page's own `scrollTo`, `scrollBy`, `scroll`, `scrollIntoView` and `focus` are
  wrapped so that the page's own scrolling is known for its own. `'gate'` takes nothing back
  and only keeps presses off; `false` turns it off. What the guard cannot tell from the user's
  own scrolling (a mouse inside the tile, a finger that may be on it) stands, with presses
  kept off for a moment: see the loader's README, "Scrolling".
- **A tile nobody is looking at stops.** Scrolled out of view for `closeAfter`, removed from
  the page, or over the cap: the frame is removed, the tile's service worker unregistered and
  its throwaway origin wiped. In a tab that is not shown, Chromium pauses a tile's media (the
  frame refuses `media-playback-while-not-visible`), so the tile is kept for
  `closeAfterHidden`. Firefox and Safari do not pause it, so there a hidden tile is stopped
  after `closeAfter`, as one scrolled away is: its sound does not go on in the background.
- **Browser features are refused.** The frame refuses every feature the loader can refuse
  (camera, microphone, geolocation, clipboard reading, autoplay, fullscreen, gamepad, …), has no
  dialogs and no downloads, and is credentialless.

## The history

History is shared by a page and every frame in it, and a tile can add entries of its own
(`history.pushState` in its frame); no sandbox stops that. In Chromium and WebKit those
entries outlive the frame, each one a press of Back that does nothing. The player also adds
an entry itself while a tile is over the page, so that Back closes it.

- When the last running tile stops (Stop, Escape, Back, the cap, scrolled away, removed from
  the page), the page steps back to where the history stood before the first one started,
  however many entries were added. This takes one or two steps and is over in well under a
  second; `onstop` is called before it, and the player's own navigation (the author link in
  the bar) waits for it.
- Over the page, the player keeps an entry of its own on top of whatever the tile adds, so the
  first press of Back closes the tile.
- **When the app navigates away while a tile runs, nothing is taken back**: stepping through
  the history would race the navigation. `host.stopAll()` only stops the tiles. Entries a tile
  added then stay, in Chromium and WebKit: after coming back to that page, Back needs one
  more press for each. An app that wants them gone cancels its navigation while
  `host.historyDirty` is true, awaits `host.stopAll({ unwind: true })`, and navigates again.
- The player uses the History API directly and copies `history.state` onto its own entry
  without reading it, so a router that keeps its place there (SvelteKit does) sees the same
  place. In development SvelteKit warns about this once (`history_api_conflict`). Its own way
  of adding an entry is not used: the component would have to import the router.

## In place or over the page

A tile runs in place of its card, or over the page: a modal that fills the window (safe
areas respected), with the bar on top. This is not the browser's Fullscreen API.

1. The app decides first: `presentation="fullscreen"` opens every tile over the page.
2. With `presentation="inline"`, a tile opens in place unless its manifest says it cannot work
   there: `sizing.minWidth` wider than the column, or `sizing.minHeight` taller than what fits
   in the window (`needsFullscreen`). Then it opens over the page.
3. `allowFullscreen={false}` turns rule 2 and the expand button off.
4. The user can expand a tile running in place and put it back. The frame is not moved, so
   **the tile keeps running**: it is not restarted either way.

Over the page: the stop button, the browser's back button and Escape close it and stop the
tile; focus stays inside and returns to the card's Play button; the page behind does not
scroll. The tile gets exactly the window less the bar.

Escape only closes it while the keyboard is on the bar. Once the user has clicked or tabbed
into the tile, every key goes to the tile, Escape included, and the page hears none of them.
The ways back from there: Tab past the tile's last field or Shift+Tab before its first, which
land on the bar and on the "Use the keyboard in …" stop (then Escape closes); and the browser's
Back, which closes the tile at the first press even when the tile has added history entries of
its own. A tile that keeps every key to itself, Tab and the browser's Back shortcut with them,
leaves a keyboard-only user the browser's own controls and a pointer: no page can take keys
back from a frame that has them.

The tiles spec has no field for a preferred presentation, and Kit invents none. `sizing`
(`width`, `height`, `min*`, `max*`, `fit`) is all a manifest says, and a designed size larger
than the column is treated as a wish, not a need. A proper field could look like
`sizing.display: 'inline' | 'expanded'`, a hint the context may ignore.

Sizes are settled by the rules every tile host shares (`resolveSize` in `@dasl/tile-lexicon`):
what the tile asks for, inside its manifest's range, inside the host's limits, never under
48 pixels. The width is always the host's. `tileLimits`, `tileStartSize` and
`tilePresentation` are exported for apps that need the same answers elsewhere.

## Firefox, Safari and iOS

Only Chromium closes every way out of a tile's origin. Firefox and Safari (every browser on
iOS included) do not block WebRTC and ignore credentialless frames, so a tile there can reach
a server its author chose: it can learn the viewer's IP address and send out what is typed
into it. Kit's choice:

- Tiles still run there, with the same boundary, label, click to start and link prompt, and
  no note before they start.
- The app's privacy text should say it instead: in Firefox and Safari (and every browser on
  iOS), a mini-app can connect to servers its author chose, for example over WebRTC, and so
  can learn the viewer's IP address and send out what they type into it.
- A tile in a tab that is not shown is stopped as soon as one scrolled away is.

An app that would rather not run tiles there at all passes `playable={tileSupport().contained}`.

When the loader cannot work, the card comes back with a plain line under it, never a broken
frame: third-party storage blocked ("Mini-apps need third-party storage, which this browser is
blocking."), a browser too old for the runtime, the loading server not answering, a tile that
no longer exists or is too large. `tileProblem(code)` has the wording. The loader's own
messages are never shown: they can carry text a tile's author chose.

## What depends on the loading server

Every running tile is served from `loadDomain` and its subdomains: the dock, the runtime and
its service worker. Cards do not depend on it. If it is down, pressing Play shows "Loading…"
and then, after `startDeadline`, "The mini-app service is not answering." Whoever runs that
server is trusted with the sandbox: it could serve a runtime that does not contain a tile.
It never sees the app's own origin data, cookies or sessions.

## Known gaps

- Seen in Chromium: a tile started right after others were closed is sometimes refused its
  service worker once. The player closes it and starts it once more before reporting a failure.

## Defaults worth knowing

- `playable` defaults to `true`: an app that passes no moderation verdict plays everything.
- `author.href` is only used when it is a path in the app (`/…`); anything else is not linked.
- "Contained" means any Chromium, whatever its version (`tileSupport`). A Chromium too old to
  enforce `Connection-Allowlist` is taken for contained all the same; the loader's WebRTC
  budget guard still runs there.

## Not included

Posting a tile, an install or "apps" page, reporting a tile, labels on the tile record itself
(apps moderate by author), and saved state: a tile's storage is wiped whenever it stops.
