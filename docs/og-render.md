# Server preview images

`@atmo-dev/kit/og-render` renders 1200×630 JPEGs. Use it in an image route in a **server or Worker only**. It is not part of Kit’s root or metadata entry. Neither Svelte nor a Vite plugin is involved. Keep the HTML/SPA route cheap: emit an absolute `og:image` URL pointing at the image route, not a render or embedded bytes. Use a static image for pages without useful public data.

## Plain Wrangler Worker

Install `pnpm add -E @takumi-rs/wasm@2.18.2` alongside Kit. This is an optional peer for this entry only. Wrangler resolves `/auto` under the `workerd` export condition to a compiled WASM module. Add the following to the Worker’s `wrangler.jsonc` (merge existing rules):

```jsonc
{
	"rules": [{ "type": "Data", "globs": ["**/*.ttf"], "fallthrough": true }],
	"d1_databases": [{ "binding": "OG_DB", "database_name": "my-og", "database_id": "<your-id>" }],
	"r2_buckets": [{ "binding": "OG_IMAGES", "bucket_name": "my-private-og" }],
	"assets": { "directory": "./public", "binding": "ASSETS" }
}
```

Keep SPA fallback routing from intercepting the image route (for example `assets.run_worker_first: ["/previews/*"]`). Include a real static `/og.jpg` in the assets. In the **Worker** tsconfig use `moduleResolution: "bundler"`, `customConditions: ["workerd"]` and Worker types. If bindings generation does not declare the font modules, add `declare module '*.ttf' { const data: ArrayBuffer; export default data; }` to a `.d.ts` file.

Use a dedicated **private** bucket, no public domain, with lifecycle expiration (e.g. 30 days under `og/my-app/`). Use the same D1 database and fixed `app` slug across isolates of one environment. Generate a migration once, review and apply through your normal D1 migration flow before enabling generation. For local setup:

```sh
node --input-type=module -e "import { ogSchema } from '@atmo-dev/kit/og-render'; console.log(ogSchema.join(';\\n') + ';')" > og.sql
pnpm exec wrangler d1 execute OG_DB --local --file og.sql
```

Never reset the budget table on deploy. Never expose schema creation or the internal cache path as a route.

```ts
import wasm from '@takumi-rs/wasm/auto';
import regular from '@atmo-dev/kit/og-render/fonts/NotoSans-Regular.ttf';
import bold from '@atmo-dev/kit/og-render/fonts/NotoSans-Bold.ttf';
import { serveOgImage, fetchOgJpeg, type OgCard } from '@atmo-dev/kit/og-render';

// Inside the app's GET/HEAD handler. readPublicProfile is app-owned. Resolve
// aliases, visibility, moderation, deletions and verified handles on EVERY request.
const profile = await readPublicProfile(actor);
const card: OgCard | null = profile
	? {
			kind: 'profile',
			brand: 'my-app.example',
			displayName: profile.displayName,
			handle: profile.verifiedHandle,
			bio: profile.bio,
			avatar: profile.avatarThumbnailCid,
			banner: profile.bannerThumbnailCid
		}
	: null;

return serveOgImage({
	request,
	app: 'my-app',
	card,
	revision: 'thumb-v1',
	assets: {
		wasm,
		regular,
		bold,
		loadImage(ref) {
			// App-owned immutable, sanitized JPEG derivatives. Never a user URL.
			if (!/^[a-z0-9]{1,128}$/.test(ref)) throw new Error('Invalid thumbnail');
			const origin = 'https://images.example.com';
			return fetchOgJpeg(new URL(`/thumb/${ref}.jpg`, origin), origin);
		}
	},
	bucket: env.OG_IMAGES,
	budget: { db: env.OG_DB, daily: 20, cycle: 300, socialReserve: 5, startDay: 1 },
	edge: { cache: await caches.open('my-app-og'), origin: 'https://my-app.example' },
	fallback: () => env.ASSETS.fetch(new URL('/og.jpg', request.url).href),
	onError: (error) => console.error('Preview unavailable', error)
});
```

Never pass session-specific or private records, user-controlled `app`, cache origin, limits or callbacks. `card: null` gives a non-cacheable 404 before validators or image reads. Use a **named** Cache API cache (not `caches.default`), a fixed same-zone HTTPS origin and no blanket CDN caching on the public image route. `edge` is optional. Public images use `no-store`; third-party platforms can retain their own copies regardless.

### Cards and assets

Omit absent images. Profiles get an initial and a neutral pink banner; invalid handles and `handle.invalid` are suppressed. The app must verify identity. The other card shape uses a full-width text layout or cropped right-hand artwork:

```ts
const card: OgCard = {
	kind: 'event', // or 'article' or 'collection'
	brand: 'my-app.example',
	title: 'An evening in the garden',
	byline: '12 May · 18:00',
	description: 'Bring a sketchbook.',
	artwork: 'immutablethumbnailid'
};
```

Supply plain, short strings; each text node is bounded to 512 UTF-16 units before layout and line-clamped. No HTML parsing or external font/emoji loading. Included Noto Sans regular and bold (from the Watch/RSVP assets, originally `https://cdn-sveltekit-og.ethercorps.io/NotoSans-{Regular,Bold}.ttf`; SIL OFL in `dist/og-render/fonts/LICENSE`) cover Latin, Greek and Cyrillic. Emoji and unsupported scripts can show missing glyphs. Custom trusted fonts must be ≤1 MiB per weight; bump `revision` when changing them.

Image references must identify the exact derivative, e.g. blob CID plus size, not a mutable URL. Resolve them only inside `loadImage`, **after admission**. The optional helper requires an exact HTTPS origin, blocks redirects, limits response bytes to 2 MiB and aborts after five seconds. Custom loaders must bound their own I/O. Use a trusted resizing service, not arbitrary uploads: the renderer checks JPEG frame dimensions (≤2048 per side and ≤2 million pixels) and byte bounds, not full file integrity. At most two images per render; no URLs go to Takumi. Loader, frame validation and decoder errors fail the attempt. A decoder may still accept a damaged JPEG, so use immutable, sanitized derivatives; these checks do not guarantee that a partial image cannot be rendered and cached.

### Cost and failure semantics

- SHA-256 covers the template version, app, revision, kind, brand, text and media references. Bump `revision` when selection or transforms change. Matching `If-None-Match` can return 304 before storage. Internal `og/<app>/v1/<hash>.jpg` entries use a 24-hour edge TTL, then private R2. Hits need no D1. HEAD and known bulk crawlers can read hits but never generate.
- A miss coalesces per bucket/key in the isolate. A transactional D1 batch claims one global per-app attempt and a ten-minute lease, then R2 is rechecked. Only after a successful awaited PUT is the lease released. Failed attempts count and keep the lease for cooldown. Other isolates on a busy key get the static preview. Attempts lasting beyond the lease may overlap a charged retry.
- Limits are safe integers: UTC `daily`, billing `cycle`, optional UTC `startDay` 1–28 (default 1), `socialReserve` 0–daily (default 0, protects the last daily slots). Bot detection is heuristic, not authorization. Missing schema/bindings, invalid or zero limits, denied quota, R2 or render failures serve a site-wide static JPEG/PNG for 60 seconds without the card validator; failed fallback gives 503. No automatic unbudgeted generation.
- These are attempt caps, **not billing caps**. Rate-limit the public route and account for record lookups, D1/R2 reads, Worker CPU, storage and other apps. Each stored JPEG is capped at 1 MiB. Check the combined bundle with `pnpm exec wrangler deploy --dry-run` and CPU with `wrangler dev --local`. A minimal local Worker including both fonts and WASM was ~2.23 MiB gzipped. Rendering may exceed free-tier CPU; if the plan cannot support it, use a static preview or precompute offline.

## Node 24 / local jobs

`renderOgCard` is the low-level, uncached renderer. Do **not** call it directly on public misses. Pass bytes explicitly, not the Worker-specific `/auto` import:

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { renderOgCard } from '@atmo-dev/kit/og-render';
const read = (id) => new Uint8Array(readFileSync(new URL(import.meta.resolve(id)))).buffer;
const bytes = await renderOgCard(
	{ kind: 'profile', displayName: 'Ada', handle: 'ada.example.com', brand: 'example.com' },
	{
		wasm: read('@takumi-rs/wasm/takumi_wasm_bg.wasm'),
		regular: read('@atmo-dev/kit/og-render/fonts/NotoSans-Regular.ttf'),
		bold: read('@atmo-dev/kit/og-render/fonts/NotoSans-Bold.ttf')
	}
);
writeFileSync('preview.jpg', bytes);
```

In Kit run `pnpm prepack` then `node --test scripts/test-og-render-package.mjs` for real Node rendering and transactional SQLite cache tests.
