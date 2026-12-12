# Link previews

Import `@atmo-dev/kit/og` directly. It has no framework, renderer, Node, network or WASM dependency. It only projects **already public** data. The app owns routing, visibility, trusted origins, lookup, response headers, cache policy and any generated image endpoint.

```ts
import { rewritePreviewHead, type Preview } from '@atmo-dev/kit/og';

const site = { origin: 'https://app.example' };
const preview: Preview = {
	title: 'Open studio',
	description: 'Friday, 6 pm',
	url: 'https://app.example/events/studio',
	image: {
		url: 'https://app.example/cards/studio.png',
		width: 1200,
		height: 630,
		type: 'image/png',
		alt: 'A printmaking workshop'
	},
	large: true
};
const html = rewritePreviewHead(shell, preview, site);
```

`normalizePreview(preview, site)` returns plain data or `undefined` for an invalid title or canonical URL. `renderPreviewHead(preview, site)` returns escaped HTML or an empty string. Both render paths normalize again; pass unescaped text. Title, description and alt are limited to 160, 500 and 1000 code points. Set actual pixel dimensions in pairs, not an aspect ratio. Only absolute HTTPS URLs on exact configured origins are accepted. Use a constant public `origin` without a trailing slash, **never** a request header. Only opt in dedicated public asset hosts with `imageOrigins`; never include arbitrary proxies, private or redirecting services. Never put secrets in URLs.

`rewritePreviewHead` expects a trusted, well-formed static HTML shell with one explicit `<head>…</head>` and normal literal tag/attribute names. It replaces title, description, canonical, Activity alternate and all `og:`/`twitter:` metadata, including stale fallback image fields. It preserves unrelated tags, comments, scripts and body; applying it again produces the same string. Not a general HTML parser or sanitizer (avoid malformed HTML, nested templates or encoded metadata keys). Missing head or absent/invalid preview leaves the shell alone. For streaming/SSR, use `renderPreviewHead` in a dedicated slot **instead of** the fallback tags.

## Social Worker mapping

Keep `src/app.html` as the generic, public fallback. In `wrangler.jsonc` extend `assets.run_worker_first` from `['/api/*']` to `['/api/*', '/profile/*']`. In `src/worker/index.ts` keep the tile-card and image branches first; insert optional status handling before the `/api/` 404. Before the final `ASSETS.fetch(request)`:

1. Pass normal browser navigations, non-GETs, files and unrelated paths straight through. Only enrich recognized preview requests to `/profile/:actor` and `/profile/:actor/post/:rkey`. Crawler detection is a performance hint, **not** authorization. Decode each path segment once and reject malformed/extra segments. Validate actor (handle or DID) and record key with the app's protocol validators. Never route arbitrary URLs to a fetch.
2. For a preview, read a known static shell from `ASSETS` (e.g. `/` on the configured origin, with a fresh request and no cookies or conditional headers). Require a successful HTML response. SPA fallback based on browser navigation headers may not apply to crawlers. Keep a generic response available on every failure.
3. Use a fixed anonymous public AppView XRPC base and `URLSearchParams`, short timeout, bounded response size and no forwarded credentials. Use `app.bsky.actor.getProfile` with `actor` or `app.bsky.feed.getPostThread` with `uri=at://{did}/app.bsky.feed.post/{rkey}`, `depth=0`, `parentHeight=0`. Resolve handle aliases to the current DID first. Verify the returned DID and, for posts, URI against the requested identity. Apply app visibility and label policy **before** rendering. Pass the JSON body, not the SDK wrapper or raw repository record.

```ts
import {
	activityUrl,
	blueskyPostPreview,
	blueskyProfilePreview,
	rewritePreviewHead,
	type BlueskySite
} from '@atmo-dev/kit/og';

const site: BlueskySite = {
	origin: 'https://atmo.social',
	siteName: 'atmo.social',
	imageOrigins: ['https://cdn.bsky.app', 'https://video.bsky.app'],
	permalink: (did, key) =>
		`https://atmo.social/profile/${encodeURIComponent(did)}${key ? `/post/${key}` : ''}`
};

const preview = isPost
	? blueskyPostPreview(data, site)
	: blueskyProfilePreview(data, site, generatedProfileCard); // optional PreviewImage
if (preview && isPost && serveStatuses) preview.activityUrl = activityUrl(data, site);
const html = rewritePreviewHead(shell, preview, site);
```

4. Return UTF-8 HTML with the original security headers; drop stale length, encoding, digest and validator headers. Start with `Cache-Control: no-store`; never mix enriched responses with ordinary navigation, authenticated responses or private data. Recheck visibility on any subsequent image/status request. No AppView or rendering work is needed on ordinary navigation.

Text posts use the avatar and a compact summary. Direct photos and gallery images (first trusted image), video stills and external thumbnails use a large card, including the media side of a record-with-media. Gallery views are limited to 20 items. Only `app.bsky.embed.gallery#viewImage` contributes images, but all items are checked for restrictions, including those after the first four attachments. Quote media is never promoted; restricted media suppresses the quote even inside a record-with-media wrapper. Profiles use display name, handle and bio with banner then avatar fallback. A third argument to either adapter replaces the image with an app-generated large card. Canonicals use the author's DID, defaulting to `/profile/{did}[/post/{key}]`. Supported identities are PLC and simple domain-based web DIDs with a valid handle.

Use anonymous, trusted AppView views only. Hidden/deleted/blocked states, nonempty labels (including custom labels, warnings, adult and signed-out opt-outs), sensitive flags and spoiler facets or `||` suppress the preview; unsafe quotes are omitted independently. If supplied, `visible(view)` must synchronously return literal `true` for each allowed author, profile, post and quote. Other results, including promises, deny display. Await asynchronous moderation before calling Kit and catch exceptions around the whole enrichment path. These defensive checks cannot recover missing labels or infer custom moderation policy. Never use authenticated, private or Spaces data, even when it lacks flags. On lookup, moderation or callback failure, keep the generic page.

## Optional rich status unfurls

Only advertise `activityUrl` if the app implements this compatibility flow. It adds a same-origin `application/activity+json` alternate ending in `/users/{handle}/statuses/{id}`. Some clients use this hint to request `GET /api/v1/statuses/{id}`. This is best effort, not a federation server, actor or ActivityPub implementation. Do not claim to serve ActivityPub or send HTML as Activity JSON.

1. Match one decimal segment. `decodeStatusId(id)` returns `{did, rkey}` or `undefined`. `encodeStatusId({did, rkey})` uses at most 120 ASCII characters of `did/rkey` and 254 decimal digits. Treat IDs as strings. These are public, reversible and forgeable, not access tokens. Longer identities still get ordinary metadata.
2. Apply the same rate limits, anonymous lookup, identity and visibility checks as above. `blueskyStatus(data, site)` produces a public Mastodon-shaped subset. Require `status?.id === id` before `Response.json(status)` and return a generic 404 otherwise. Never serialize the raw response. Do not embed status JSON in HTML.
3. Status content includes escaped text, line breaks, safe UTF-8 mention/link facets, and at most one visible quote's linked author and text. External facet links require explicit `linkOrigins` in the status options. Attachments include up to four trusted own images and alt text or a still/thumbnail, not a video player. `created_at` comes from the record; `application` uses the site's name and origin. Missing timestamps disable status support, not ordinary previews.

Test the built Worker separately in workerd with fixture responses; Kit's tests exercise the pure transformations, not routing, crawler behavior or production caches.
