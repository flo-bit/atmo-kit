# Stickers

`@atmo-dev/kit/stickers` shows stickers in twelve materials, lets people pick them and arranges them in a paper sticker book. It has three parts, each also available on its own:

| Import                          | Contents                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `@atmo-dev/kit/stickers`        | `Sticker`, `StickerMaterialPicker`, `BookskySticker`, `StickerPicker`, `StickerBook`, `StickerPage`, `StickerPocket`, plus both below |
| `@atmo-dev/kit/stickers-data`   | Record parsing, renditions, material recipes, Booksky looks, sticker book edits. No Svelte, DOM or network                            |
| `@atmo-dev/kit/stickers-render` | Canvas 2D materials, Booksky surfaces, tilt and peel for any framework. No Svelte                                                     |

Your app resolves image URLs, lists stickers, applies moderation, stores choices and writes records. The kit never fetches or writes anything; it loads only the image URLs you pass.

## Show a sticker

```svelte
<script lang="ts">
	import { Sticker } from '@atmo-dev/kit/stickers';
</script>

<Sticker src={url} alt="Smiling star" material="Holo" tilt class="size-32" />
```

- `src` is a URL you have resolved and trust. It may be cross-origin: pixels are never read, so no CORS headers are needed. The image is requested without a referrer.
- Size it with `class`. Artwork is contained and centred. A drop shadow class such as `drop-shadow-lg` follows the outline.
- `material` is one of `stickerMaterials`: Matte, Gloss, Washi, Pearl, Gold, Silver, Rose Gold, Holo, Glitter, Prismatic, Confetti, Sparkle. Anything else renders as Matte.
- Without `tilt`, the light follows the mouse over the sticker. With `tilt`, the sticker also turns toward the pointer, including touch. `tilt="page"` follows the mouse anywhere on the page. Add `sway` for one slow turn after a few idle seconds.
- `peel` lets the viewer drag the sticker up off the page (long press on touch). It returns when released. Pass `peel={{ target: () => element, ondrop }}` for a drop target: the element gets `data-sticker-over` while the sticker is over it, and `ondrop` runs on release there. Use `touch: 'up'` with `touch-action: none` to also lift on an upward swipe. What a drop means is up to you.
- `animated` marks an animated WebP. It plays uncoated, because a canvas would freeze its first frame. Check with `isAnimatedWebp` on the first 21 bytes of the file. Image CDNs usually flatten animation.
- `fallbackSrc` is a second trusted URL for the same artwork, tried once if `src` fails, for example your own origin behind a CDN. There is no retry loop.
- `fallback` is a snippet shown when the image fails (both URLs, if you gave two). `onerror` runs once at that point.
- `light={{ x, y }}` fixes the light instead of following the pointer, both axes from -1 to 1. Give several stickers the same object and they are lit as one. A new position eases over.
- `curl` draws the sticker with one corner lifted off the page; a number from 0 to 1 sets how far. The corner eases up and down when it changes. Change `settle` to any new number to roll the sticker down onto the page once.
- `booksky={{ look, image }}` draws a Booksky design's finish from its clean `image` (one URL or several tried in order) with `look` from `readBookskyLook`, with the same light, tilt, curl and peel as a material. `src` and `fallbackSrc` are then its finished preview, shown until the first live frame and kept if no clean image loads. `material` and `regions` are ignored. Unlike `BookskySticker`, the clean image loads right away; use it where the sticker is already on show, as the sticker book does.

On the server and before the image loads, `Sticker` is a plain `<img>`. A Matte sticker without tilt stays one. Otherwise a canvas (`[data-sticker-layer]`, hidden from assistive technology) shows the complete frame and the image keeps layout, alt text and hit testing. With reduced motion the sticker does not turn or sway, light moves at half strength, peel skips its curl and flight, and animated stickers are coated and so held still.

## Choose a material

```svelte
<script lang="ts">
	import { Sticker, StickerMaterialPicker, type StickerMaterial } from '@atmo-dev/kit/stickers';
	let material = $state<StickerMaterial>('Matte');
</script>

<Sticker src={url} alt="Smiling star" {material} tilt />
<StickerMaterialPicker bind:value={material} source={url} onchange={save} />
```

Each swatch is the artwork in that material and catches the light on hover and focus. `source` takes a URL, image or canvas; `materials` limits or reorders the choices; `label` names the group.

## Read records

```ts
import {
	readBluemojiItem,
	selectBluemojiRendition,
	stickerMaterialRecipes,
	stickerOption
} from '@atmo-dev/kit/stickers-data';

const item = readBluemojiItem(uri, cid, record.value);
const blob = item && selectBluemojiRendition(item.renditions, 'sticker')?.blob;
```

- `readBluemojiItem` validates a `blue.moji.collection.item` record: canonical DID URI, CIDs, PNG or WebP blobs within the Bluemoji size caps, `formats_v1` and legacy `formats_v0`. It returns `undefined` for anything unusable.
- It also returns `undefined` for adult-only and self-labelled items. Pass `{ sensitive: true }` to get them with `adultOnly` and `labels` set, then apply your own policy. Labeler verdicts, blocks, `copyOf` provenance and deletions are yours to check either way.
- `selectBluemojiRendition(renditions, 'inline' | 'sticker' | 'original')` returns the nearest available blob. Turning a blob into a URL is your job.
- `item.material` is a material name read from the record's `material` object by `readStickerMaterial`. Write `stickerMaterialRecipes[name]` to store one; Matte has no recipe, so omit the field. The object is an Atmo extension using [Booksky design](https://lexicon.garden/nsid/app.booksky.sticker.design) finishes, not an upstream Bluemoji field. Unknown finishes read as Matte and unknown foil colours as Silver.
- `stickerOption(item, previewUrl)` and `stickerSelection(item)` build the picker's types below.

## Show a Booksky collectible

An [`app.booksky.sticker.design`](https://lexicon.garden/nsid/app.booksky.sticker.design) record carries two pictures: `preview`, the sticker finished, edged and lit at rest, and `image`, the clean picture before any of that. `BookskySticker` shows the preview and, while someone interacts with it, draws the finish live from the clean image.

```svelte
<script lang="ts">
	import { BookskySticker } from '@atmo-dev/kit/stickers';
	import { readBookskyLook, stickerCdnUrl } from '@atmo-dev/kit/stickers-data';

	let { did, record, verified } = $props();
	// Plain data: read it in a server load and pass it to the page if you prefer.
	const { look, reason } = $derived(readBookskyLook(record));
</script>

<a href="/collectible/…">
	<BookskySticker
		preview={[stickerCdnUrl(did, record.preview.ref.$link), verified.preview]}
		image={[stickerCdnUrl(did, record.image.ref.$link), verified.image]}
		{look}
		alt={record.alt ?? record.name}
		class="aspect-square w-full"
	/>
</a>
```

- **`preview`** is the record's `preview` blob. It is the only thing requested at rest, and it stays for every design that cannot be drawn.
- **`image`** is the record's top-level `image` blob, never the preview: a preview is already coated, and coating it again doubles its edge, finish and light. It is requested lazily. For image art, `art.image` is the same picture.
- Both take one URL or a list tried in order when one fails to load, for example a CDN address and then your own verified route. `stickerCdnUrl(did, cid, 'thumbnail' | 'full')` builds the Bluesky CDN address; it defaults to `full`. The CDN sends no CORS headers, which is fine here because pixels are never read.
- **`look`** comes from `readBookskyLook(record)`. It reads only how the design is finished. Validating the record, its blobs, its pinned URI and CID, and moderation stay with your app.
- **`interactive`** is `'hover'` by default: nothing but the preview image exists until the sticker, or the link or button around it, is hovered, focused or touched. Then the clean image loads, a canvas takes over once it has painted, and both are removed again shortly after. Use `'always'` on a detail page, and `false` for the preview alone. `tilt` (default on, or `'page'`) and `sway` work as on `Sticker`.
- Exactly one picture is visible at any time. The preview keeps the alt text, layout and hit testing, so links, taps and keyboard navigation are untouched. Focus or a tap without a pointer over the sticker rocks the light across it once. With reduced motion the sticker does not turn or rock.

`readBookskyLook` returns `{ look }` or `{ reason }`. A reason means the preview is the faithful picture:

| Design                                                                        | Result                                                              |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Image art, emoji art and most built-in art                                    | Drawn                                                               |
| Renderer 1, and 2 with a custom `edgeWidth`                                   | Drawn                                                               |
| Renderer 3 and newer (`BOOKSKY_RENDERER` is 2)                                | Preview: undocumented, and its preview is laid out at another scale |
| Built-in `portrait`                                                           | Preview: drawn from the holder's own profile picture                |
| Built-in `bookClub` and built-ins the kit does not know                       | Preview: not laid out like their clean image                        |
| Unknown finish without layers, unknown layers, cut or edge, or no stated edge | Preview                                                             |

What is drawn, from the record's `finish` or, when present, its `layers`:

- **Base:** `print`, `foil` (metal in the picture's own colour), `holo` or `washi`.
- **Glitter:** `prism` shards, round `sequins` or `hex` flakes, with `density` and `tinted`. `dotGlitter` is sequins, never Sparkle's stars.
- **Gloss:** the laminate, from 0 to 100.
- **Edge:** a white die-cut `edge` at Booksky's 6.6% or the record's `edgeWidth`. Its outline is the preview's own silhouette once the preview has loaded, so holes in the picture are backed by paper exactly as published. Only that silhouette is used, never the preview's colours.
- `color`, `outline`, `rounded` and the dot of a `dot` cut are already part of the clean image. They are not drawn again.
- A record that is exactly one of the twelve materials as Atmo Stickers publishes them (`stickerDesignRecipe(material)`, flush image art, renderer 1) has `look.material` set and is painted as that material, pixel for pixel.

The textures are the kit's own, not Booksky's engine, so a live frame is close to the preview without matching it flake for flake. Frames cut flush have exactly the clean image's alpha. For your own canvas, `createBookskySurface(canvas, cleanImage, look, { ratio, backing })` from `@atmo-dev/kit/stickers-render` returns a painter like `createStickerSurface`; `backing` is the loaded preview, for the die-cut outline.

## Pick a sticker

Place `StickerPicker` inside your own sheet or popover. It does not open a dialog, fetch a catalog by itself, upload files or write records.

```svelte
<script lang="ts">
	import {
		StickerPicker,
		type StickerProvider,
		type StickerSelection
	} from '@atmo-dev/kit/stickers';

	let {
		provider,
		place,
		close,
		upload
	}: {
		provider?: StickerProvider;
		place: (item: StickerSelection) => void;
		close: () => void;
		upload: () => void;
	} = $props();
</script>

<StickerPicker
	{provider}
	sources={['saved', 'explore']}
	onselect={(item) => {
		place(item);
		close();
	}}
	onupload={upload}
/>
```

- Omit `provider` or pass `sources={[]}` for just the upload action. Omit `onupload` to hide it. Sources default to `saved`, `created`, `explore` in that order. Pass only sources the viewer can access.
- `StickerProvider` receives a `StickerQuery` (`source`, trimmed `query`, optional `cursor`, `signal`). Return a promise of `{ items: readonly StickerOption[], cursor?: string }`. Honor the abort signal and omit the cursor at the end. Reject for a retryable error. Keep the provider stable and replace it when switching accounts.
- Provide a trusted `previewUrl`, canonical `at://<did>/blue.moji.collection.item/<rkey>` URI, record `cid`, `name`, `alt` and at least one `StickerRendition` (`cid`, PNG/WebP `mimeType`, optional `width` and `height`). Invalid references and duplicate URIs are skipped. The host owns validation, moderation and preview URL lifetime.
- `onselect` receives the original record and blob references, **not** the preview URL. `rendition` prefers `sticker` (512) over `inline` (128). No blob is copied.

## Render without Svelte

```ts
import { laminateSticker, peelSticker, renderSticker } from '@atmo-dev/kit/stickers-render';

// One static frame, for thumbnails and previews.
renderSticker(canvas, image, 'Gold');

// A live sticker on an image that is in the page.
const coat = laminateSticker(image, { material: 'Holo', tilt: true });
coat.update({ material: 'Gold', tilt: true });
coat.destroy();
```

- `renderSticker(canvas, artwork, material, { light, regions })` draws the artwork into the canvas at its current pixel size, contained and centred, lit from `STICKER_REST_LIGHT` unless you pass `light` (`x` and `y` from -1 to 1). It returns a `(x, y) => void` painter for later light changes, or `undefined` if the artwork or canvas has no size yet. `createStickerSurface` is the same without the first frame. Call again after the artwork or canvas size changes.
- Sparkle, Confetti and Prismatic size their flakes and facets by how large the artwork is shown, so a big sticker carries more, relatively finer pieces and a thumbnail keeps a readable few. `laminateSticker` and `Sticker` measure this themselves. For your own canvas pass `ratio`, its pixels per displayed CSS pixel (`canvas.width / canvas.clientWidth`). Without it the canvas counts as a 512px sticker at any resolution, which keeps baked previews consistent. Wide and tall artwork is never stretched.
- Artwork is an image, canvas, `ImageBitmap` or `OffscreenCanvas`. Every frame has exactly the artwork's alpha: nothing is drawn outside it and translucent edges stay translucent.
- `laminateSticker(image, options)` inserts the canvas after the image, follows size changes and pointer input, and removes everything on `destroy()`. Stack the image and `[data-sticker-layer]` in one grid cell at the same size, as `Sticker` does.
- `peelSticker(element, options)` adds the peel to an element containing the image. `lightSticker(image, x, y)` repaints an attached sticker for your own motion. `driveSticker(image, x, y)` does the same and holds the sticker's own light until you call it without a position, from where it eases back.
- Importing is safe on the server; calling needs a browser. Textures are procedural and shared across stickers. There are no dependencies, model downloads or WebGL.

### Spot materials

`regions` puts other materials on parts of a sticker, for example gold foil on an outline. This exists in the renderer only: the kit has no mask editor, and nothing in a record describes regions.

```ts
renderSticker(canvas, image, 'Matte', {
	regions: [
		{ material: 'Gold', mask: outline },
		{ material: 'Holo', mask: badge, strength: 0.6 }
	]
});
```

- **Coordinates.** A mask is stretched over exactly the rectangle the artwork is drawn into, whatever the mask's own resolution. Author it at the artwork's aspect ratio. A mask at a lower resolution gets soft edges from scaling.
- **Coverage.** Only the mask's alpha counts; its colour is ignored. Coverage at a pixel is mask alpha times `strength` (0 to 1, default 1).
- **Blending.** Each region cross-fades toward a complete frame of its own material: `result = result × (1 − coverage) + region × coverage`. At coverage 1 the region material replaces what is below, at 0.5 it is an even mix, at 0 nothing changes.
- **Order.** Regions apply in array order over the base material, so a later region covers an earlier one where they overlap. A region may use the base material to restore it on top of another.
- **Outside.** Where no region has coverage, the base material shows unchanged.
- **Alpha.** The result keeps the artwork's alpha everywhere. Masks cannot add or remove anything from the silhouette, and coverage outside the artwork has no effect.
- **Light.** Every region is lit by the same light as the base, so tilt moves all reflections together. A region's material is rendered for the whole artwork and then cut out, so its reflections and edge highlights sit where they would if the whole sticker had that finish.
- **Static output.** The same inputs and light give the same pixels. `renderSticker` with regions is a still frame like any other.
- **Cost.** No regions, an empty array, zero strength, a mask with no size, or leading regions in the base material all take the normal path with no extra buffers. Otherwise each distinct region material is painted once per frame.

`Sticker` and `laminateSticker` accept the same `regions`. They are compared by identity, so pass a new array to change them and keep the same array between updates. Masks must be loaded before use.

## Sticker book

`StickerBook` shows the pages of an [`app.booksky.sticker.book`](https://lexicon.garden/nsid/app.booksky.sticker.book) record as a paper book, with the loose stickers in a pocket under it. The owner can arrange it; everyone else gets a still book.

```svelte
<script lang="ts">
	import { StickerBook, type StickerBookItem, type StickerBookValue } from '@atmo-dev/kit/stickers';

	let {
		record,
		stickers,
		owner,
		save
	}: {
		record: StickerBookValue;
		stickers: StickerBookItem[];
		owner: boolean;
		save: (book: StickerBookValue) => void;
	} = $props();
	let book = $derived(record);
</script>

<StickerBook
	{book}
	{stickers}
	editable={owner}
	onchange={(next) => {
		book = next;
		save(next);
	}}
	oninspect={(sticker) => open(sticker)}
/>
```

- **`book`** is `{ pages, favorites? }` in the record's own units: `x` and `y` are the sticker's centre in ten-thousandths of the page, `scale` is a percentage from 50 to 200, `rotation` is tenths of a degree clockwise from -1800 to 1800, `z` stacks, `peeling` curls a corner. Every page is 6 wide by 7 tall. A sticker at scale 100 is a square 23% of the page's width, times the design's own `scale`. You can pass the whole record value: fields the kit does not know, on the record, a page or a placement, come back unchanged.
- **`stickers`** is every verified copy the account holds, placed or not: `{ grant: { uri, cid }, src, alt, name, material?, scale?, href?, fallbackSrc? }`. `src` is clean artwork together with a `material`, or a finished preview without one. A placement or favorite is matched to a sticker by grant URI **and** CID. The pocket is worked out: stickers that no page holds.
- **`booksky`** on a sticker draws a Booksky design's finish live, lit by the book's light, instead of a flat picture: `{ look, preview, image }`, with `look` from `readBookskyLook` and `preview` and `image` as URL lists tried in order, for example `stickerCdnUrl` and then your own route. Set it only when `readBookskyLook` returned a look; a design it cannot draw keeps its preview in `src`. Keep `src` and `fallbackSrc` on the preview too: they are shown on pages that are not drawn yet and when no clean image loads. Curls, peeling, the pocket and reduced motion work as for any sticker. Clean images are requested only for the open and neighbouring pages and the pocket, and once painted a design is a still canvas until the light moves.
- **What is not in `stickers` is not drawn**, and is never lost either. A placement whose grant you could not resolve stays in the record through every edit. Removing its page moves it to a neighbouring page; if there is none with room, the page cannot be removed. An unresolved favorite keeps its slot and can be moved or removed by the owner.
- **`editable`** defaults to `false`. Verify ownership yourself; the kit only draws.
- **`onchange(book)`** runs for committed edits only: a drop, a menu choice, a finished title, undo and redo. It never runs during a drag. The value is a new object; inputs are not mutated. Set your own `updatedAt` and `$type` when writing. Pass the value back as `book`: a value with the same pages and favorites keeps the undo history, anything else (a reload, another device) starts it over.
- **`oninspect(sticker)`** runs when a viewer chooses a sticker, and from "Details" in the owner's sticker menu. Without it, a viewer's stickers with `href` are links.
- **`bind:page`** is the index of the open page.
- **`orientation`** lets the book lean and catch the light by how a phone is held. See [Tilt](#tilt).

What the owner can do:

| Action                               | Pointer and touch                                                                                  | Keyboard                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Turn the page                        | Drag or swipe a page across, tap an outer edge, swipe sideways on a trackpad                       | Arrow keys, Page Up and Down, Home, End, or the edge buttons |
| Add pages                            | Turn on past the last page: two pages are added                                                    | The same keys and the edge button                            |
| Stick a sticker                      | Drag it out of the pocket onto a page. By touch, drag upward or press and hold first               | Enter on it in the pocket                                    |
| Move                                 | Drag, also across the fold                                                                         | Arrow keys on the sticker, Shift for larger steps            |
| Turn and resize                      | Two fingers: pinch, twist and move together. With a mouse, the two handles on the selected sticker | `[` `]` and `+` `-`                                          |
| Bring to front                       | Moving a sticker puts it on top                                                                    | `.` to the front, `,` to the back                            |
| Curl a corner                        |                                                                                                    | `c`                                                          |
| Favorite                             | The star on a sticker in the pocket                                                                | `s` on a placed sticker, or the star button                  |
| Details (`oninspect`)                |                                                                                                    | `i`                                                          |
| Back to the pocket                   | Drag it onto the pocket                                                                            | Delete                                                       |
| Insert, title, reorder, remove pages | The page's menu and its title                                                                      | The same                                                     |
| Undo, redo                           | Buttons in the corner once there is something to undo                                              | Ctrl or Cmd Z, with Shift to redo                            |

There is no toolbar and no menu on a sticker. A selected sticker shows it by lifting off the paper a little with one corner curled; that curl is only a sign of selection and is never written to the record. Curling a corner for good, stacking a sticker under others and opening its details have no pointer control of their own.

**Two fingers.** On a placed sticker, two fingers move, turn and size it at once around the point between them. The second finger may land beside a small sticker. While a sticker is selected, both fingers may be anywhere on the pages: the sticker then turns and grows where it is and follows the fingers' movement. Fingers can come and go without a jump, and the whole gesture is one edit and one undo step. A cancelled touch puts the sticker back.

**Placement.** A sticker that is dropped, placed or adjusted is nudged just far enough to lie on its page, not cut off at an edge or in the fold, whatever its size. A sticker that lies straight is whole on the page. A turned one is kept in by half of what the corners of its square would need, because artwork rarely fills them: at 45° a corner of the square can reach over the edge by a tenth of the sticker's width, and anything drawn there is cut off. Existing placements are never moved just by showing a book; `fitPlacement` is the same rule as a function. A selected or carried sticker is drawn whole even where it overlaps the fold, so one saved half out of sight can still be picked up.

**Pocket.** One strip under the book holds the favorites first, in their order and marked with a filled star, then the loose stickers. A favorite that is stuck on a page appears there once as a shortcut to it, not as a second copy. Tapping a star adds or removes a favorite, up to five, without lifting the sticker. With none chosen, the first five of `stickers` are shown as favorites, as the lexicon defines the default, so pass them in the order they were earned; the first change writes the list out. Viewers see only the loose stickers.

**Adding pages.** Turning on from the last page adds two pages (in a spread, also the missing right-hand page) as one edit when the turn goes through. A swipe that is let go early adds nothing, and nothing is added while the open pages are still empty, or for a viewer.

Limits of the lexicon are respected: 50 pages, 200 placements a page, 5 favorites, titles of 64 graphemes. A book that already exceeds them is shown as it is.

The book opens as a spread when it is at least 600px wide and as single pages below that. It sizes itself to the width it is given and to the height of the window; set `--sticker-book-offset` to the height of everything else on screen (default `15rem`) if yours differs. One light, following the mouse, falls on the paper and on every finish at once. A turning page folds over along a line that follows the pointer, with a soft light along the curl that fades into the page's own shading beside the spine as it flattens, and its shadow on the paper, and falls back if let go early; the pages themselves are only clipped and transformed, never painted again. The stickers on the sheet that turns, and only those, catch the light as it comes round: each is repainted for the turn's side, progress and the book's light into the canvas it already has, in steps, and eases back to the book's light when the turn ends or is let go. Matte stickers and the pages that lie still are not repainted, no canvas is made and nothing is loaded for it, and a slow device paints fewer steps. With reduced motion pages change without a turn, stickers land without being rolled down, and the book and the light stay still. The pages next to the open ones are rendered hidden, so their images load ahead at low priority; their materials are drawn only once the book is still, and nothing further away is requested.

On a phone the owner's finger on a sticker moves that sticker: placed stickers and liftable pocket stickers use `touch-action: none`, capture the pointer and show no long-press image menu. Everywhere else on the page a vertical swipe scrolls your document and a horizontal one turns the page. A sideways drag along an overflowing pocket scrolls it. A viewer's touches only scroll, turn and inspect. While a sticker is carried only its transform changes, and stickers that are not being touched are still images lit once.

### Tilt

The open book is one object. It leans up to 4° toward the mouse, eases back when the mouse leaves, and the same lean moves the light on the paper, the shading beside the spine, the book's shadow and every finish, a little differently on the left and the right page. The pocket and everything around the book stay where they are. Dark paper is matte: its highlights are a quarter as strong as on light paper (`--paper-glare`), and its depth comes from shadow and grain.

- The book holds still while a pointer is down on it, a page turns, a sticker is carried or a title is typed, so nothing moves under a hand. Places on the paper are worked out for the book as it leans: a sticker lands under the pointer.
- By touch, a finger on blank paper tips the book toward it. That is one transform: the touch still scrolls, turns pages and pinches as before, and the finishes are lit again only for a finger that rests.
- `orientation` follows how the device is held instead. It works only on a secure page (HTTPS) of a device that reports its tilt, and the kit never asks for permission. Where a browser wants to be asked (iOS), call `requestStickerOrientation()` from a button of your own and set `orientation` when it resolves `true`. `stickerOrientationAvailable()` tells you whether to show that button. On plain HTTP both are `false` and the touch behaviour above is all there is.
- The lean is drawn in frames only while it changes. A book at rest, or one that has arrived, runs no loop. With reduced motion there is no lean at all.
- `StickerPage` on its own reads `--book-lean-x` and `--book-lean-y` (-1 to 1) from any ancestor for the same paper light. `projectTilt` and `unprojectTilt` are the book's geometry, for a host that draws over the pages.

`StickerPage` and `StickerPocket` are the same paper on their own, for a profile or a list: `<StickerPage page={book.pages[0]} {stickers} />` and `<StickerPocket stickers={stickerBookPocket(book, stickers)} />`.

`@atmo-dev/kit/stickers-data` has the edits as pure functions for servers, tests and other interfaces: `stickerBookPocket`, `stickerBookSpots`, `stickerBookSize`, `sameStickerRef`, `placeSticker`, `updatePlacement`, `movePlacement`, `fitPlacement`, `stackPlacement`, `removePlacement`, `addPage`, `titlePage`, `movePage`, `removePage`, `canRemovePage`, `stickerBookFavorites`, `toggleFavorite`, `moveFavorite`, `removeFavorite`, `sameStickerBook` and `STICKER_BOOK_LIMITS`. They return a new value, or the same one when nothing changes.

The kit does not fetch, verify grants, persist or resolve conflicts. Show save state and errors around the book yourself.

## Limits

- Apps own source resolution, sticker providers, state, network, moderation enforcement and writes.
- Materials are presets, not an arbitrary layer renderer. There is no 3D depth preview, cutout editor or background removal.
- Animated stickers are never coated while playing.
- Copy, download and sharing should use your verified original, not a coated canvas. A canvas that drew cross-origin art cannot be exported at all.
- Coated canvases are capped at 768px on the longest side with tilt, and at 384px and two pixels per point without.

See the [local examples](../src/playground/gallery/Stickers.svelte) at `/components/Sticker`, `/components/StickerMaterialPicker`, `/components/BookskySticker` and `/components/StickerPicker`, and the [sticker book](../src/playground/gallery/StickerBooks.svelte) at `/components/StickerBook`, `/components/StickerPage` and `/components/StickerPocket`.
