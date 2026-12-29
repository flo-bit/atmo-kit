# @atmo-dev/kit

## 0.57.1

### Patch Changes

- 8a5441f: Move focus out of the article description when Enter or Arrow Down reaches a loading body. Markdown editors show a loading status until ready and an alert if loading fails. Input during loading is not buffered.
- eb0438e: Keep the default dialog focus behavior when a `Modal` autofocus target cannot receive focus.
- 6fd1db0: Label optional permissions in login and signup, and explain how to opt out when signing up. Defaults and requested scopes are unchanged.
- 4eb9bfa: Keep `PhotoLightbox` open after a short downward pull followed by a pause. A quick flick or a pull over 100 pixels still dismisses it.
- f383644: Use the handle or DID for the `UserProfile` heading and avatar when the display name is blank, and omit blank handle links.

## 0.57.0

### Minor Changes

- e78d75b: Share event cover designs between `EventCoverArt`, editor previews and image exports. Add Swiss, Modular, Ticket, Editorial and Gig, refresh the existing presets and choose a stable textless default for new events.

## 0.56.1

### Patch Changes

- 759d203: `EventView` fetches MapLibre only when it shows a map: for an event with coordinates, in a browser with WebGL2. Other event pages no longer download it.
- ed24112: `EventView` fetches the Bluesky post editor only when the share dialog opens for someone who can post. Event pages no longer download it for readers.

## 0.56.0

### Minor Changes

- 448f893: Mark the default cover the event editor draws for a new event with `atmoGenerated: 'default'` on its `media` entry. Uploaded images and presets the host picks stay unmarked.
- 448f893: Add an optional `dataRequest` to `TilePlayer` for sending one tp-data payload on readiness and receiving untrusted replies from that frame. Export `TILE_DATA_REQUEST_VERSION` from `@atmo-dev/kit/tiles`.
- 448f893: Export `mountTilePreview` from `@atmo-dev/kit/tiles` for isolated, read-only previews of unpublished invitation folders.
- 448f893: Add `atFetch` for standard tile hosts and `TilePlayer`'s `onready` callback for connected viewports. Export `TILE_VIEWPORT_READY_VERSION` from `@atmo-dev/kit/tiles`.

## 0.55.1

### Patch Changes

- 5d1ccae: Let hosts offer a pinned tile one verified image from its context through `getBlob`, without granting record or Space reads.

## 0.55.0

### Minor Changes

- 3bae741: Allow apps to trust an explicitly allowlisted publisher for a pinned private event tile without changing the event author, Space authority or RSVP permissions.

## 0.54.0

### Minor Changes

- 4b9b375: Add an optional `signedOutRsvp` snippet to `EventView` and `EventRsvp` to replace the login prompt for signed-out viewers.

## 0.53.0

### Minor Changes

- 8a82a8d: Allow hosts to opt into a pinned private calendar invitation by the event author on the standard tile network. The new `TILE_TRUSTED_EVENT_VERSION` marker identifies support for context and confirmed self-RSVP writes without private reads or writer references in replies.

## 0.52.1

### Patch Changes

- 470d603: Let WebTile hosts provide a separate subject, account handle and action labels for write confirmations. Existing plain-text prompts still work.

## 0.52.0

### Minor Changes

- 0c9dea4: Let signed-out connected tiles request host sign-in for one explicitly declared scope after user activation. The optional `TileAtproto.signIn` callback grants no access.

## 0.51.0

### Minor Changes

- 3d3b8c4: `EventEditor` can import an event into a new event's open form: `getImportState()` says whether an import would replace work, and `importEvent(prefill, allowReplace)` replaces the whole form, keeping the visibility. With a `draftKey`, the import is stored at once as the draft.

## 0.50.0

### Minor Changes

- f0fdee7: Add opt-in connected tiles with pinned playback, explicit network policies, host-provided context, scoped record adapters and confirmation for writes. Add a viewport mode for connected pages without player controls, and an optional event page snippet to EventEditor.

## 0.49.0

### Minor Changes

- 7219f2c: `EventEditor` can keep unsaved changes in the browser. Pass `draftKey` to turn it on; without it nothing is stored. A draft is kept per key with the visibility it was written under, restored onto the loaded values, offered with Restore and Discard when the visibility differs, and removed after a save, a delete, a discard or an undo. With drafts on, the form takes no edits while a save runs or while the page confirms a restored draft's visibility. The browser asks before leaving a page with changes no draft holds.

  The editor no longer shows the hashtag hint and its topic link below the description, which left the page without asking.

## 0.48.1

### Patch Changes

- 29d39b9: The event editor keeps its form in one model and saves from a snapshot of it, so an edit made while a save is running is no longer written by that save. No change to its props or adapter. A save writes only the fields that were changed in the form; everything else, the Public or Unlisted choice included, is kept as the event's record has it.

  Clearing an event's description in the editor now saves the event without one. Before, the old description and its facets stayed in the record. A description changed to text with no hashtags, links or mentions no longer keeps the old facets either.

## 0.48.0

### Minor Changes

- 76a1aaf: Add `BookskySticker` at `@atmo-dev/kit/stickers` to show `app.booksky.sticker.design` collectibles from their preview and light their finish, layers and white die-cut edge from the clean image on hover, focus or touch. `@atmo-dev/kit/stickers-data` gains `readBookskyLook`, `stickerDesignRecipe` and `stickerCdnUrl`, and `@atmo-dev/kit/stickers-render` gains `createBookskySurface`. `Sticker` gains `booksky` and `StickerBookItem` an optional `booksky` (`{ look, preview, image }`), so sticker book pages and the pocket draw Booksky finishes live under the book's light, with curls, peeling and fallbacks.
- 76a1aaf: Add `StickerBook`, `StickerPage` and `StickerPocket` at `@atmo-dev/kit/stickers`: a paper book for `app.booksky.sticker.book` records with draggable page turns, a pocket of loose stickers, and owner editing (place, move, two-finger turn and resize, favorites, pages, undo and redo) that keeps unknown fields and unresolved placements. Pure book edits are at `@atmo-dev/kit/stickers-data`. `Sticker` gains `fallbackSrc`, a fixed shared `light` and `curl`. Sparkle, Confetti and Prismatic now size their flakes and facets by the displayed size of the sticker.
- 76a1aaf: Add `StickerPicker` and its provider and selection types at `@atmo-dev/kit/stickers` for app-supplied sticker search, browsing and uploads.
- 76a1aaf: Add `Sticker` and `StickerMaterialPicker` at `@atmo-dev/kit/stickers` with twelve materials and optional tilt and peel, Bluemoji record parsing and material recipes at `@atmo-dev/kit/stickers-data`, and a framework-free canvas renderer with spot material regions at `@atmo-dev/kit/stickers-render`.
- 76a1aaf: `StickerBook` leans a few degrees toward the pointer as one object, with the paper, the spine, its shadow and every finish lit by the same lean. It holds still under a hand, during page turns and with reduced motion. New `orientation` prop and `requestStickerOrientation` for following a phone's tilt on secure pages, opt-in. The light on a turning page now fades into the page instead of switching off, dark paper is matte, and the stickers on the turning sheet catch the light as it turns (`driveSticker` at `@atmo-dev/kit/stickers-render`).

## 0.47.3

### Patch Changes

- 7fb8c54: Event pages check for WebGL2 before mounting the location map, so a browser without it no longer puts the page into SvelteKit's error state.

## 0.47.2

### Patch Changes

- 1c68277: Event pages no longer crash in browsers without WebGL2: the location map is left out, and the address and map links stay.

## 0.47.1

### Patch Changes

- cf03a04: Add opt-in Atmosphere logos with a Svelte component and a separate data entry.
- 2f9a5ae: Add opt-in plyr.fm music cards, host-scoped playback and public metadata adapters. Match current plyr.fm track and collection links in page cards.

## 0.47.0

### Minor Changes

- 5ef5e93: Add an optional `permission` prop to `ReportDialog` so apps can request reporting access on demand and show who receives the report.

## 0.46.2

### Patch Changes

- d209167: Keep page drafts in sync with undo, redo and cancelled transactions. Clear the saved draft after image uploads while retaining edits made during the save.

## 0.46.1

### Patch Changes

- b57a8e9: Show avatar images without a default background or border and request WebP for Bluesky avatars to preserve transparency. Missing and failed images keep their styled placeholders.

## 0.46.0

### Minor Changes

- e36253b: Add `@atmo-dev/kit/og` for static-shell link previews, public Bluesky post and profile metadata, and optional status unfurls.
- e36253b: Add a server-only `@atmo-dev/kit/og-render` entry for profile and content preview JPEGs, with optional Worker caching, generation budgets and a pinned Takumi peer.

## 0.45.0

### Minor Changes

- 4e0b92c: Add framework-free viewer adapters for Standard.site subscriptions and recommendations, Grain favorites and comments, Watch review likes and Tangled stars. Apps supply authenticated reads and writes, session guards and moderation.

### Patch Changes

- 4e0b92c: Retag nested Popfeed identifiers when converting ratings and diary logs, and retain watched markers with unknown identifier fields. Count distinct works when removing or replacing the fourth favourite on lists with duplicates.

## 0.44.0

### Minor Changes

- 4fbc1ed: Add browser-safe `planRating`, `planWatchlist`, `resolveWatchlist` and Popfeed record builders to `@atmo-dev/kit/watch-data` for movie and TV ratings and watchlists. Apps supply full records, handle conflicts when conversions would lose data or a list changed, and perform the writes.

## 0.43.0

### Minor Changes

- be4f428: Groups: `forum` and `chat` content tabs (`GroupContentTab`, `GROUP_CONTENT_TABS`, `groupTabLabels`, after articles). `GroupTabSettings` only turns them on or off, with no "Anyone can read" choice: each forum category and chat channel sets who reads it.

## 0.42.0

### Minor Changes

- 1a444c2: Add `@atmo-dev/kit/tangled` and `@atmo-dev/kit/tangled-data` for [Tangled](https://tangled.org). The data entry (no Svelte, safe on the server) parses Tangled links (repositories, issues, pull requests, commits, file lines, snippets) and reads them with the caller's `fetch`: `getRepo`, `getRepos`, `getIssue`, `getCommit`, `getFile`, `getSnippet` (both the current `org.tangled.snippet.string` and the older `sh.tangled.string`), `getActivity` and `getStar`, plus `starRecord`, `starRepo` and `unstarRepo` through the app's `RecordWriter`. Reads time out after 3000 ms, show nothing of accounts the AppView hides or does not know, and contact only knots and PDSes that Tangled or Bluesky runs unless `hosts` allows more. The UI entry adds `tangledLinkEmbeds` (cards for each kind of link, with an optional Star button) and `TangledRepoCard`, `TangledIssueCard`, `TangledCommitCard`, `TangledCode`, `TangledRepoList` and `TangledActivity`.

### Patch Changes

- 1a444c2: `LinkEmbed`: after its Load button (`clickToLoad`) is pressed, the focus moves to the embed that takes the button's place instead of falling back to the page.

## 0.41.0

### Minor Changes

- 1d35dfd: New `@atmo-dev/kit/watch` and `@atmo-dev/kit/watch-data` for atmo.watch's films and shows. `watch-data` (no Svelte, safe on the server) has Popfeed's review, list and list item records, the view types (`MediaSummary`, `ReviewCardModel`, `MediaListModel`), ratings, list kinds and favourites, TMDB and record image URLs, atmo.watch and Popfeed link parsing with link builders, `reviewFromRecord`, `loadAtmoWatchReview`, which reads a review from atmo.watch's public index, and `loadWatchReview`, which reads it from its author's PDS, for apps' servers. `watch` adds `Rating`, `RatingInput`, `RatingSummary`, `PosterPlaceholder`, `PosterCard`, `PosterGrid`, `ReviewCard`, `ListCard` and `watchReviewLinkEmbed`, which shows links to a review as a card.

## 0.40.0

### Minor Changes

- b61778f: Add `@atmo-dev/kit/page-cards/match`: `matchCard(node)` (kind, legacy card type, settings and edit level) and `readCard` for renderers, without the card types' writes. It is about 6 KB gzipped; `matchCoreCard` from `page-editor/core` also pulls in the drawing renderer.
- b61778f: `@atmo-dev/kit/page-editor/core` gets the core pack's pure card halves, moved from Blento's page.atmo editor: one `CoreCardType` per card kind with `match`, `read`, `write`, `fields`, `create` (blank settings and `fromUrl`), sizes, frame origins and metadata, plus `newCardNode`, `applyCardEdit` (the difference write that keeps unknown fields), `matchCoreCard`, `readCard`, the social icon platforms and the drawing renderer (`perfect-freehand`). A new card of each of Blento's 49 offered types gives exactly the node and tasks Blento's editor gives.
- 0b3e03c: `@atmo-dev/kit/page-editor/core` gets selection and clipboard helpers: `selectNode`, `selectAll`, `selectedNodes`, `removeSelection`, `copySelection` (`application/x-page-atmo+json` plus `text/plain` and `text/html`), `readClipboard`, `pasteNodes` (new ids, tasks carried, another account's blobs turned into `uploadImage` tasks or dropped), `pasteUrl` and `pasteFile`.
- 5452a01: `@atmo-dev/kit/page-editor/core` gets the document, commands and history: `createPageEditor(host, doc)` with `run`, `transaction` (coalescing by key), `undo`/`redo` (off while a save writes), `subscribe` and `save`; and `applyCommand` with exact inverses for every command (`insertNode`, `removeNode`, `moveNode`, `setCell`, `setCells`, `editCard`, `setStyle`, `replaceNode`, `addSection`, `moveSection`, `addPage`, `removePage`, `restorePage`, `setPage`, `setHome`, `setNavigation`, `setTheme`, `setSite`). `Commands.setStyle` now takes the look keys only (`surface`, `color`, `rotation`, `width`), and `restorePage` an optional `key`.
- e4a37f5: `@atmo-dev/kit/page-editor/core` gets drafts and conflicts: unsaved edits are kept per page in `host.drafts`, keyed by the site and the base CID, as the commands that made them. The editor gains `restoreDrafts`, `reload` (keep the edits as drafts, read the site again, apply drafts still on their base, return stale ones), `reapply` (replay a stale draft onto the new version, listing commands whose target is gone) and `overwrite` (save over the other version with the CIDs read now).
- f3937e6: `@atmo-dev/kit/page-editor/core` gets the grid layout, moved from Blento's editor: collision fixing, compaction, mirroring between the narrow and wide arrangements, which arrangement leads (read from the layout), and placing new cards. The editor's `setCell` uses it by default (`fixGridFor`), and its undo restores every cell that moved. The collision resolution is react-grid-layout's, vendored without React.
- de6a89d: `@atmo-dev/kit/page-editor/core` gets pages, navigation and sections, moved from Blento's editor (`pages.ts`, `stack.ts`, `links.ts`, `lists.ts`, `text.ts`, `look.ts`): `startSite` (Posts stores `preset: 'list'`), `addPage`, `deletePage`, home, menu, post pages, section, link and list edits, and the site's look. They run on a draft and become commands through `editCalls`, so they undo like every other edit. Also `blankDocument` and `capabilities(doc)` for progressive disclosure. Sections have no headings: `setStyle` refuses a label on a top-level node. `Commands.setPage` also takes `preset`.
- 6506a9f: `@atmo-dev/kit/page-editor/core` gets the page.atmo save pipeline, moved from Blento (`saveSite`, the save tasks, `markStored`/`hasUnsent`, `prepareCopy`, `blobCid`, `FakeRepo`) with Blento's write tests, and `saveDocument(host, doc)`, which runs it behind the host's gates: `canWrite`, the viewer owns the document, no site over legacy records without `host.legacy`, `repo` on every write, `swapRecord` on every delete, and `host.forbiddenRecords`. Also `parseSafeUrl` and `readLimited` for host endpoints, and `PageSaveError`.
- bcbc241: Add `@atmo-dev/kit/page-sources`: Blento's page.atmo source resolver (`resolveSource`, `resolveNode`, caches, deps, freshness) with its recorded tests, plus `fetchJson` for plain JSON XRPC calls, `sourceReader` for card types, and `replayFetch`/`withoutGlobalFetch` for per-type deps tests. Sources now fail closed: without `allowedOrigins`, `#endpoint`, `#didService` and `fetchJson` call nothing. `DEFAULT_ALLOWED_ORIGINS` is the standard set. The `page` stand-in types for sources are now `page-sources`' own.

### Patch Changes

- e4a37f5: Overwrite after a conflict writes only the records this editor changed; another tab's newer versions of untouched pages and the site stay. Without `host.drafts`, drafts are kept in memory, so Reload after a conflict keeps the edits.
- 6506a9f: `saveDocument` refuses a save that has a stored page to delete when the host has no `repo.deleteRecord`, before anything is written (it used to write the pages and site first and fail at the delete).
- 5452a01: The editor replays edits made while a save writes onto the saved document, so tasks the save finished (uploads) stay finished and no `blob:` link comes back. Before, the next save could redo an upload into image content or write a `blob:` link, and every later save failed as invalid.

## 0.39.0

### Minor Changes

- 341788b: `@atmo-dev/kit/page`: the page.atmo format (from Blento's `@blento/atmo-page`). The lexicons (`@atmo-dev/kit/lexicons/page.atmo.*.json`, with `list` added to `page.preset`) and their generated types, which replace the stand-in record types; `validateRecord`, `withinBudget`, `isValidPath`; the record checks `recordIssues`, `isValidRecordKey`, `isSafeUri`, `isSafeSvg`; node builders and `freeId`; routing (`route`, `pageHref`, `itemHref`, …); `toColor`; and four fixture sites at `@atmo-dev/kit/page/fixtures/<name>/bundle.json`. Stored AT URIs must be public (`at://`); `at:space/…` URIs are refused.

## 0.38.0

### Minor Changes

- 53e27b2: Add `Menu`, `MenuItem` and `MenuSeparator`: actions or links behind a button, with an optional icon, a destructive look, disabled items and separators. `AccountMenu` and the menu of `GroupJoinButton` now use them.

  Add `EmojiPicker`, the picker of the post composer and Streamplace chat, for picking one emoji (a reaction) in a `Popover`. It is still fetched when first shown. Its category row now uses Sketchy Icons and sits at the bottom, the skin tone list has its own surface instead of showing the emoji behind it, the search field looks like Kit's inputs, arrow keys move up and down the grid, and the loading state has the size of the loaded picker. On narrow screens the reaction picker in Streamplace chat opens above or below the message instead of off screen.

## 0.37.0

### Minor Changes

- 0efb8f5: `EventCard` takes an optional `belowTitle` snippet, a short line shown under the event's title.
- 3c80a53: Add `@atmo-dev/kit/page` and `@atmo-dev/kit/page-editor/core` with the shared page.atmo types (`PageHost`, `CardType`, commands, selection, `SettingsField`, `SaveResult`). Types only; no runtime code yet.

## 0.36.0

### Minor Changes

- 1f46565: `@atmo-dev/kit/page-theme`: page.atmo themes (from Blento's `@blento/atmo-theme`). `resolveTheme`, `themeToCss`, `themeAttributes`, `nodeColorVars`, presets, ramps, contrast and the theme fonts, with one stylesheet per font at `@atmo-dev/kit/page-theme/fonts/<id>.css` (plus `all.css`). The kit now depends on four font packages, pinned exactly so page text keeps its metrics: `@fontsource-variable/geist` 5.2.8, `geist-mono` 5.2.7, `nunito` 5.3.1, `source-serif-4` 5.3.2. `theme.css` no longer scans page code; apps that show pages add `@import '@atmo-dev/kit/page.css'` after it.

## 0.35.1

### Patch Changes

- 41b2390: The wheel over a `PostComposer` in a page scrolls the page again, instead of being held by the composer. Only `PostComposerDialog` keeps scroll inside.

## 0.35.0

### Minor Changes

- 4e11a80: Depends on `@atcute/lexicons` 3 (was 2), so apps on lexicons 3 get one copy. Kit's behaviour is unchanged. Runtime dependencies updated: tiptap 3.35, bits-ui 2.24, valibot 1.6, emoji-picker-element 1.30, hls.js, tailwind-merge and `@atcute/bluesky-richtext-parser`.
- 1c7833d: Groups: a `photos` content tab (`GroupContentTab`, `GROUP_CONTENT_TABS`, between events and articles), `GroupGalleries` (a group's galleries as a grid) and `GroupGalleryEditor` (title, description, photos in order with alt text). `GroupTabSettings` takes `membersOnly`, the tabs that get no "Anyone can read" choice.

## 0.34.0

### Minor Changes

- ce3ff94: Groups: a new `@atmo-dev/kit/groups` entry for Atmosphere Groups (`org.atgrp`) pages and lists, with `GroupAvatar`, `GroupHeader`, `GroupRow`, `GroupJoinButton`, `GroupTabs`, `GroupAbout`, `GroupMembers`, `GroupPosts`, `GroupEvents` and `GroupArticles`. They show what the app passes and call back for joining, leaving and admitting; nothing in them reads a group host. The types and helpers without UI are in `@atmo-dev/kit/groups-data`.

  For admins and for posts that stay in a group: `GroupAboutEditor` (name, picture, description, website, who can join), `GroupTabSettings` (which content tabs a group has and who reads them), `GroupInviteForm`, `GroupPostActions` (reply, like and delete buttons), waiting invitations in `GroupMembers` (`invites`, `onwithdraw`, `busy`) and `onremove` on `GroupArticles`. `GroupJoinButton` takes `busy`.

  `compressImage` takes the image types a server accepts as a fourth argument, and re-encodes a small file of any other type as WebP instead of returning it unchanged.

  `postRecordImages(embed, src)` turns the images a post record embeds into an embed to show, with addresses the app chooses: for posts read as records, such as those in a group's space, whose images are on no public CDN.

- 0beb39d: Tiles: `TilePlayer` tells a running tile the page's theme (scheme, accent, base, background, foreground) over tp-data, live, with a `theme` prop to override it; one press on a tile that was let go of now gives it the keyboard.

### Patch Changes

- f0ba847: Live HLS playback that gets stuck starts again by itself. After about ten seconds without network, hls.js 1.7 can go on loading video for ever without playing it and without reporting an error, so the player showed a spinner until the page was reloaded. `startHls` now restarts a live stream that has had nothing to play for ten seconds while segments keep arriving, or while the browser is online and nothing arrives at all. It leaves alone a stream that is paused, has not started yet or is offline, and waits longer after each restart that did not help.
- f0ba847: A channel socket that drops no longer turns a live stream "offline". `Channel.live` came only from segment messages on the socket, so 15 seconds without the socket (stream.place refuses sockets with 429 above about ten per address) took a healthy video down. `live` now keeps its last value while the socket is not connected, and the channel asks the node for the latest segment every five seconds instead, so a stream that really ends or starts in that time is still noticed. `StreamPlayer` also keeps playing while its engine receives media, whatever `live` says, and stops within about ten seconds once the media stops. Engines gain an optional `lastMediaAt()`.
- f0ba847: `StreamPlayer` goes back to WebRTC after falling back to HLS. On the `low` delay a player that had fallen back stayed on HLS for the rest of the visit. It now tries WebRTC again in the background once HLS has played for a minute, less often after each try that fails, and when the browser comes back online, and switches only once video arrives. The settings menu keeps the chosen delay ticked and says when it is not working, instead of ticking "Smoother". A live stream whose HLS code could not be fetched (the network was down at the moment of the fallback) now keeps trying instead of ending on "This video could not be played". New export: `probeWebRTC`.

## 0.33.0

### Minor Changes

- 985d639: Inline palette scripts (`PaletteApply`, event `ThemeApply`) now have a constant body, with the palette in data attributes, so a Content Security Policy can allow them by hash. New `@atmo-dev/kit/csp` entry exports `kitInlineScriptHashes` (and `kitInlineScripts`); also exported from `@atmo-dev/kit`.

## 0.32.1

### Patch Changes

- 4521250: The video player keeps the chosen playback speed when the stream is attached after it was chosen (hls.js loads after the player), instead of falling back to 1×.

## 0.32.0

### Minor Changes

- 0fa80f0: `PhotoLightbox` takes two optional snippets. `photo` draws each slide and gets the plain image as `image` to keep, wrap or replace (a replacement marked `data-lightbox-photo` is moved by the pull-down gesture), with `current` for the photo on screen. `actions` adds controls for the photo on screen in the bottom-right corner, beside the position. Without them nothing changes.

## 0.31.0

### Minor Changes

- 8b92766: A code fence's whole info string is kept. In ` ```js title="a.js" {1,3} `, `js` is the code block's `lang` and the rest its new `meta`, written back as it was. The editor's language menu keeps `meta` when the language changes, and reading shows only the language. Such a fence no longer falls back with `codeMeta`. That reason is still in `MarkdownFallbackReason` but is no longer reported. Code that rebuilds a fence from `lang` alone should add `meta`.
- 8b92766: HTML and front matter kept with `keepHtml` and `keepFrontMatter` are edited in the editor as their source text instead of as boxes edited in a dialog. An HTML block and front matter are text blocks like a code block. HTML inside a line is text marked like inline code: typing inside a tag edits it, typing beside it does not. Typing, Enter, paste and Backspace work on the source as in code, so nothing replaces a selected box any more. Front matter is still read only at the start, and a text opens with the cursor after it. The new `focusText()` on `RichTextEditor` puts the cursor there. Reading never inserts HTML as HTML, as before.

## 0.30.0

### Minor Changes

- e0403c6: Pages with raw HTML, front matter or CRLF line endings can open as rich text and be written back unchanged. Each needs an option: `parseMarkdown` (and `parseArticleText`, `RichTextEditor`, `ArticleEditor`) take `keepHtml`, `keepFrontMatter` and `keepLineEndings`. Kept HTML is an `html` node, as a block or inside a line, and is written back exactly as it was. Front matter is a `frontMatter` block at the start. A CRLF text is read with `\n` and written back with `\r\n`; a text that mixes line endings still falls back. In the editor, HTML and front matter show as source boxes (and HTML inside a line as a chip), edited in a small source dialog. `RichText` and `ArticleView` show HTML as its source text and never insert it as HTML; an app can render it with the new `html` snippet, which gets the raw, unsanitized value. Plain text and descriptions use the HTML's source without comments, and leave out front matter. Without the options nothing changes.

  `RichTextBlock` and `RichTextInline` gain an `html` member, and `RichTextBlock` a `frontMatter` member. TypeScript code that narrows these types and assumes every other node has `children` must handle them, e.g. `if (node.type === 'html') return node.value;` next to `code`, or `'children' in node`. `inlineText(node)` from `@atmo-dev/kit/richtext` gives the text of any inline node, including kinds added later.

  Also: `readPastedArticle` takes `{ keepFrontMatter }`; front matter may start with `#` comment lines and a byte order mark, and a `+++` fence is closed only by `+++`.

## 0.29.0

### Minor Changes

- 823dd27: Developer notes open as rich text. Inline code and math keep the link and formatting around them in the editor (`**`x`**`, `[`x`](…)`). Relative links (`/docs`, `other.md`, `#heading`) are kept in the document and the Markdown instead of being dropped; they are shown as text unless the app resolves them with `linkTargets.relative`, whose result must pass `safeLinkHref`. `parseMarkdown` returns `complete: false` and a list of `fallbacks` when it gave up on part of a text, and `RichTextEditor` / `ArticleEditor` take `onincomplete` to refuse editing such a text. `documentToEditor` and `editorToDocument` are exported from `@atmo-dev/kit/richtext`. Copied selections are written as Markdown, and nested emphasis such as `***Wow, nice!***` is no longer over-escaped.

  Two changes apps without these options see: copying from a Markdown editor now puts Markdown on the clipboard as plain text (pasting prose into a plain-text field elsewhere shows its escapes, such as `1\. Not a list`), and a relative link in the editor is saved instead of being dropped to its label; it is shown in the editor with a dotted underline and no address, and as text when reading.

- 823dd27: `RichTextEditor` and `ArticleEditor` take `commands`: the app's own entries in the `/` menu and the touch toolbar, with a label, icon, keywords and a `run(editor)` that may be async. Task list items in the editor are no longer spaced wider than other list items.

## 0.28.0

### Minor Changes

- 08e642f: Mini-apps: Play starts a tile at once in Firefox and Safari too; the "This browser does not fully isolate mini-apps" note before the first run is gone. `createTileHost` no longer takes `noticeSeen`/`onNoticeSeen`, and the host no longer has `noticeSeen()`/`markNoticeSeen()`.

## 0.27.0

### Minor Changes

- a882f57: Article editor: code blocks are highlighted while written (lowlight, loaded with the first code block and per language), with a language menu and a copy button; `highlightCode` and `codeLanguages` configure it. With the new `deferUpdates`, a long text is written to `value` once typing pauses (off by default), and `flush()` writes it at once.

  Link targets: `linkTargets` on the parser, `parseArticleText`, `RichText`, `RichTextEditor`, `ArticleView` and `ArticleEditor` keeps links that are not HTTP(S), such as at-URIs of an app's records, and leads them to the app's own `href` or `component`. Link embeds can take such a target alone on its line with `matchTarget`.

## 0.26.0

### Minor Changes

- baeb0e6: Mini-apps in chat, descriptions and comments: `TilePlayer` takes `compact`, a small one-row card (picture, name, author) that opens the tile over the page and stays in place meanwhile; `tileLinkEmbed({ compact: true })` uses it, and `StreamChat` always does. Chat messages show a card for each tile at-URI in their text (at most three), keep its room while it loads and leave it out of the text where it ends it; only embeds with a compact form get at-URIs from chat text, so other `matchAtUri` embeds (post cards) stay out of the chat. `tileLinkEmbed`'s `verdict` gets a third argument, `{ by }`, the DID of whoever wrote the link (the chat's sender, `RichText`'s new `by` prop, or `loadLinkEmbedData`'s `by` option), and can answer `pending` (nothing of the tile shown, and no card asked for yet) or `hidden` (the link as written, and no card asked for), also when cards are loaded ahead on the server. A verdict that throws counts as hidden; a card that fails to load is the link as written. `tileCardFrom('/api/tile-card')` is a `loadCard` that asks the app's own endpoint, so viewers never contact a tile author's servers. Link embed components get `compact` and `by`, `LinkEmbedLoadOptions` gets `by`, and an embed with a compact form declares `compactHeight`. `TILE_COMPACT_HEIGHT` and `TileVerdictContext` are exported. Show past a content warning now moves the keyboard to the Play button, and card pictures are loaded with `referrerpolicy="no-referrer"`.

## 0.25.0

### Minor Changes

- 81995a1: Link embeds: a line that is nothing but an at-URI can be shown as an embed. An embed opts in with `matchAtUri({ uri, authority, collection, rkey })`; without one such lines stay text, as before. `RichText`, `loadLinkEmbedData` and `RichTextEditor` (loading, typing, pasting, saving) all take them; `isBareAtUri` and `atUriParts` from `@atmo-dev/kit/richtext` test for one. `LinkEmbed` now shows any `url` that is not a web address as text instead of rendering nothing. `paragraphParts` and `plainTextParts` take an `{ atUri: true }` option for this; without it, and for `RichText`'s custom `embedLink`, predicates still see URLs only. A new `requests: 'app'` marks an embed whose card comes from the app: it is loaded ahead and never put behind a load button. Embed components get the app's `clickToLoad` as a prop, also in the editor. Mini-apps: `tileLinkEmbed` from `@atmo-dev/kit/tiles` shows a line that is only a tile's at-URI as a `TilePlayer`, and `loadTileCard` from `@atmo-dev/kit/tiles-data` reads a card from the tile's own record.
- 81995a1: Mini-apps: `TilePlayer` plays DASL web tiles (`ing.dasl.masl`) from a new `@atmo-dev/kit/tiles` entry, with `@atmo-dev/kit/tiles-data` for pointer parsing, sizing and the run cap without UI. A tile starts only on a click, runs in a sandboxed frame inside a labelled boundary, in place or over the page, and stops when it leaves the view. The player's bar stays on screen while any of the tile is, a tile cannot scroll the page or leave entries in the history, and `@dasl/tile-loader` is pinned to an exact version.

## 0.24.0

### Minor Changes

- 20f07c5: `EventEditor`: an adapter can now say why a save failed. Throw the new `EventSaveError` (from `@atmo-dev/kit/events-data`) from `putRecord` or `uploadBlob`, and the editor stops the save and shows its message beside the save button in place of "Failed to create event. Please try again.", or that line if the message is blank. That includes a new event's default cover, whose failed upload otherwise saves the event without it. Other errors are shown as before.
- 8ee404b: `EventEditor`: a page can now reword the visibility switch and show a choice as unavailable. `visibilityOptions` also takes options, `{ value, label, description, unavailable }`, for the kit's three choices: `label` and `description` replace a choice's name and the line under the switch, for example "Members only" for a private event that a group's members can see, and choices left without them keep the kit's words. A choice with `unavailable` is shown but can't be picked, with that reason under the switch. The choices and how they save are unchanged. `EventVisibilityOption` is exported from `events-data`. Plain strings and the default Public / Unlisted switch work as before.
- dc94103: Add an optional `icon` prop to `Avatar` for the picture-less fallback (still a single person by default), and an optional `kind: 'person' | 'group'` on `HostProfile` so "Hosted by" can show a group icon for a group host without a picture.

### Patch Changes

- 593d690: `EventView`: when someone other than the host opens an event they just created for that host (such as a group), the "Event created" share text names the host, by its display name or else its handle: `<host name> is hosting "<event>"!`. With no name for the host, it is only the event's name and link. A host sharing their own event still gets `I'm hosting "<event>"!`.
- 20f07c5: `EventEditor`'s error line is announced by screen readers when it appears, such as when a save fails, as the kit's other error lines already are.
- 8ee404b: `EventEditor`: for an existing event, the editor keeps a `visibility` of `'private'` instead of setting it to `'public'` or `'unlisted'` from the record, which can't tell Private from Unlisted. A page editing a private event sets `visibility` to `'private'`, before or after the editor mounts.
- 81a2ecb: `EventEditor`: copies made with "Add recurring events" get the event's discovery setting (`preferences.showInDiscovery`), so a copy of an Unlisted event is Unlisted too. They were written without one, so they were read back as Public.

## 0.23.0

### Minor Changes

- d9e6034: `ArticleView`'s `cover` and `RichText`'s `imageSrc` accept a `SizedImage` (`src`, `srcset`, `sizes`, `width`, `height`, `loading`, `fetchpriority`), so apps can reserve an image's space before it loads and serve resized versions. Unsafe addresses and malformed candidates are dropped, and tall images in articles keep their proportions. `sizedImage` (from `@atmo-dev/kit/media`) normalises one. Plain addresses work as before.

## 0.22.0

### Minor Changes

- 7ced64e: Article images have captions: the title of a Markdown image, `![alt](url "caption")`, is shown under it in a `<figure>` by `RichText` and `ArticleView` instead of as a tooltip. In the editor the field under an image is gone; clicking an image (or Enter while it is selected) opens a dialog for its alt text and caption, with a button to remove it. `RichTextEditorImages.altLabel` is removed.
- 70360a8: Add `DataLabel`, a plain-language page for what an app saves, where, and who can see it, with optional Sketchyicons, `getDataLabelIssues`, and a `data` footer link.
- afbd43b: Event cards without the event page's optional peers: `@atmo-dev/kit/events/card` has `EventCard`, `eventLinkEmbed` and `loadAtmoRsvpEvent` and does not load the map. `eventLinkEmbed()` with no options shows atmo.rsvp event links, read from its public index. Event cards that link outside the app open in a new tab.
- 08d8321: Add `NotificationList`, `NotificationSettings` and `NotificationPushToggle` for an app's notifications.
- afbd43b: `StreamCard` and `VideoCard` in `@atmo-dev/kit/streamplace`: a live stream with a silent hover preview, and a recording with length and views. The playback engines (`startWebRTC`, `startHls`) are exported for apps building their own playback.
- afbd43b: `StreamChat` and `StreamChatPopups` in `@atmo-dev/kit/streamplace`: live chat for a `Channel` with replies, reactions, mentions, link embeds and cards, message ages and the streamer's moderation actions, and brief popups for new messages while the chat is hidden. `streamLinkEmbed()` shows channel links as cards. `Channel.receive()` applies events an app supplies itself.
- afbd43b: Near-instant playback from Streamplace cards. `StreamCard` opens the stream's WebRTC session as soon as it is pointed at, focused or pressed, previews without a delay, and leaves the session for `StreamPlayer` to take over. `VideoCard` loads playlists for cards in view and the first seconds of media on hover, which `startHls` plays from. New `warmWebRTC` and `prefetchHls` for other links; `startWebRTC` shares sessions by URL and takes a `keep` option.
- afbd43b: `StreamPlayer` in `@atmo-dev/kit/streamplace`: live streams over WebRTC with HLS as the fallback and as the smoother option, and recordings, with quality, delay, stats, picture in picture and theater mode. It shares its controls with the event players, whose live player now uses the same playback engine.
- afbd43b: Streamplace beyond link parsing: `@atmo-dev/kit/streamplace-data` has types, API reads for live streams and videos, and chat text helpers (links, mentions, reactions), with no UI imports. `@atmo-dev/kit/streamplace` adds `Channel`, one streamer's live state and chat over a single socket, writing through an app-supplied `RecordWriter`.

  `@atmo-dev/kit/streamplace` now contains Svelte code and needs a Svelte-aware bundler. Code that imported `parseStreamplaceLink` from it in plain Node imports it from `@atmo-dev/kit/streamplace-data` (or the main entry) instead.

### Patch Changes

- afbd43b: Grain albums load again: the client reads Grain's current gallery and feed endpoints, and fails on the notice the retired ones return instead of listing it as an album.
- afbd43b: Event players keep the sound the way the viewer set it: muting a recording, or unmuting a live stream, was undone as soon as the controls re-rendered.
- afbd43b: Video players load their poster from hosts without CORS headers again: the video element only uses CORS mode when there is a captions file to fetch.

## 0.21.0

### Minor Changes

- 69ebcca: `swipeBack` takes `{ follow: false }` to go back on release without moving the page.

## 0.20.0

### Minor Changes

- 53c0b4d: Touch gestures: mobile drawers (`IconRail` with `mobile="drawer"`, `WorkspaceSidebar`) follow a finger, opening with a swipe right on the page and closing with a swipe left, and slide out when dismissed (`swipe={false}` opts out); `PhotoLightbox` closes when a photo is pulled down; new `PullToRefresh` component; new `swipeBack` helper for pages that go back instead of opening a drawer. `Modal` exposes `bind:ref` and `bind:overlayRef`.

## 0.19.2

### Patch Changes

- 95a4a9c: `PostComposer` takes `layout="inline"` for a composer that sits in the page, such as a reply field under a post: no header or dividers, with Cancel and the submit button at the end of the toolbar.

## 0.19.1

### Patch Changes

- 1096291: Rich text editors place the cursor at the end when the empty room below the text is clicked. Mention suggestions open in the top layer, so a dialog no longer cuts them off; they open above the text when there is more room there.

## 0.19.0

### Minor Changes

- 8f37de6: Article Markdown for long-form writing: `parseRichText(text, { markdown: true, article: true })` wraps single newlines, keeps images, tables, footnotes, task lists and math and reads up to 200,000 characters; `RichText` renders them (`imageSrc` for app-owned image destinations, `codeBlock` and `math` snippets for app-owned highlighting and formulas); `RichTextEditor markdown="article"` edits them, with `images={{ upload, src }}` for pasted, dropped and picked files. Existing Markdown parsing and editing are unchanged.
- 8f37de6: Article writing closer to a notes app. `RichTextEditor markdown="article" menus` (on in `ArticleEditor`) adds a slash menu of blocks and insertions, a formatting bar for selected text with a "turn into" list, a link field on `Mod-K` and for a link under the cursor, and on touch screens a toolbar above the keyboard. Article Markdown gains `==highlighted==` text and GitHub's five callouts (`> [!NOTE]`, …), parsed, written, edited and shown by `RichText`; `RichTextBlock`'s `blockquote` has an optional `callout` and `RichTextInline` a `highlight`. Code blocks in the article editor have a language field. In `ArticleEditor`, the arrow keys move between title, description and text.

  Link embeds can be part of the page instead of appearing after it: an embed's optional `data` loads what it shows, `loadLinkEmbedData(document, embeds, { fetch })` runs those on the server, `preloadLinkEmbeds` loads the components before the page is drawn, and `RichText`/`ArticleView` take the result as `embedData`. `EventView` takes `embedData` too. Post, profile, article and event embeds support it. Footnotes get a link back to where they are referenced. `ArticleView` shows `content` when both it and `children` are given.

  Profile embeds and profile links follow the label rule posts already have: labels an account gives itself that are not about moderation, such as `bot`, no longer hide them.

  Publications can choose their colors: `publicationRecord` takes a `theme` of two palettes and writes it as `preferences.accentColor`/`baseColor` and as standard.site's `basicTheme`, `parsePublication` reads it back. New `PalettePicker` chooses an accent and a base color, `PaletteApply` gives the document a palette while mounted, and `baseColorRgb`/`accentColorRgb` have the palettes as RGB.

- 8f37de6: New `@atmo-dev/kit/articles` (and `@atmo-dev/kit/articles-data` without UI) for long-form writing on standard.site records: `ArticleView`, `ArticleEditor`, `ArticleCard`, `ArticleCodeBlock`, `PublicationIcon`, `articleLinkEmbed` for article cards, parsers and builders for publication and document records, and the article typography.

  `PostComments` loads the replies to a post and shows them as comments, with `oncomment` to write one in the app; `EventComments` now uses it. `PostComposer` takes `link`, a card for the first post that needs no lookup and can be posted without text, and `notice`, an optional line saying where the post goes; it no longer asks before discarding content it opened with. `IconMaker` makes a square icon from a color and a drawing.

  Article images, covers and publication icons are PNG, JPEG, WebP or AVIF. GIFs are not accepted for now: `prepareArticleImage` says so, and the record builders refuse them.

### Patch Changes

- 8f37de6: `hasModerationLabel` no longer counts labels an account applies to itself that are not about moderation, such as `bot`. Post embeds and event comments by such accounts are shown again. Labels from moderation services, self-applied system labels (`!no-unauthenticated`, …) and content warnings still keep content out.

  YouTube link embeds show the video's thumbnail behind the play button, unless the app set `clickToLoad`. `ExternalEmbed` takes `providerPoster` for the same in other places; posts keep using only their own thumbnail.

## 0.18.1

### Patch Changes

- 761c69f: `PostComposer` keeps a link card after its URL is deleted from the text, and a post can be just the card. The card goes when it is removed, or when another link takes its place.

## 0.18.0

### Minor Changes

- fe8971f: `AccountMenu` can list other signed-in accounts and an "Add account" action through the new optional `accounts`, `onswitch` and `onadd` props.

## 0.17.0

### Minor Changes

- 6a3b678: `EventEditor`'s visibility switch can offer Private. `visibilityOptions` lists the choices, Public and Unlisted by default; `visibility` is bindable, so a page can follow the choice and save a private event its own way; and `confirmVisibility` is asked before the choice changes, so a page can show a dialog first and return `false` to keep the current choice. Only a public event is saved with `showInDiscovery: true`. `EventVisibility` is exported from `events-data`.

## 0.16.0

### Minor Changes

- c827180: `EventView`, `EventCard` and `EventEditor` take `mediaUrl`, a function of `{ did, blob }` that returns the address of an image in the event's `media`, or `null` to leave it out. Without it they use the public CDN as before. A page passes its own for an event whose pictures must not reach a public CDN, such as one in a permissioned space. `EventMediaUrl` is exported from `events-data`.

### Patch Changes

- 94dae46: A new event is saved without its default cover when that cover fails to upload, rather than not at all. A cover the host chose, an image or a preset, still fails the save when it doesn't upload.

## 0.15.1

### Patch Changes

- e570f0d: Bundle the Markdown parser into the kit. Its packages' development builds import CommonJS, so in an app's dev server and browser tests the Markdown `RichTextEditor` failed to load unless the app added the parser to `optimizeDeps.include`. Apps need no configuration now, and the parser packages are no longer dependencies.
- e570f0d: Fix embeds looking wrong while editing: `RichTextEditor`'s list, link and code styles no longer reach into an embed, so a post no longer gets a bullet next to it. `EventEditor` now shows links to other events as event cards in the description, as the event page does.

## 0.15.0

### Minor Changes

- 6e5ddcf: `PostComposer` is now a full composer: threads, images, video with captions, GIFs, emoji, link previews, content warnings, languages, reply and quote settings, and drafts. `onsubmit` receives the content to publish. Controls can be turned off with `features`, and `limits`, `labels`, the GIF search, link previews, drafts, content warnings and languages are all props. `PostComposerDialog` is the same composer in a dialog that fills small screens and stays above the on-screen keyboard. `CharRing`, `blueskyGifSearch` and `blueskyLinkPreview` are exported too.

  **Breaking:** the old `PostComposer` (a text field with a counter, taking `value`, `editor` and `maxLength`) is gone. Use `InlineEditor` with `CharRing` for that.

  `LinkCard` has a new look: the image fills the card with the site and title over it, and links without an image are a text card. `localHref` opens a path in the app in the same tab instead.

  `ExternalEmbed` takes `embeds` and `PostContent` takes `linkEmbeds` to show links as link embeds instead of cards.

  Fix `LinkEmbed` being exported as a type only, which made `import { LinkEmbed } from '@atmo-dev/kit'` fail type checks in apps.

- 6e5ddcf: Add `RichTextEditor`, the editing counterpart of `RichText` with the same switches. With `markdown` it is a Notion-like editor for the kit's Markdown: shortcuts such as `# `, `- `, `> ` and `**bold**` turn into formatting as they are typed, pasted Markdown is read, and `value` is the Markdown source. With `embeds`, an embeddable link pasted on an empty line (or typed and followed by Enter) is shown as its embed right away; the stored text just has the URL on its own line. `InlineEditor` is now the plain-text mode of the same editor. The event editor uses it for descriptions.

  Add one list of link embeds for viewing and editing. `RichText` takes `embeds` and shows a bare link alone on its line as an embed, now in plain text as well as Markdown. The defaults are posts, profiles, YouTube and Klipy GIFs; `setLinkEmbeds` chooses the embeds (and `clickToLoad`) for a whole app, `LinkEmbed` renders one link, and `eventLinkEmbed` from `@atmo-dev/kit/events` adds event cards. Event descriptions now also embed YouTube links. `embedLink`/`linkEmbed` on `RichText` keep working.

  `@atmo-dev/kit/richtext` adds `richTextToMarkdown` and `sameRichText`. Code blocks keep their language (`lang`), and link detection no longer includes a trailing `>` in a URL.

  The YouTube player is now only the player: a black frame with a round play button, without the caption row and Stop button below it.

  Mention suggestions look like the login form's account search, with avatars. They wait for two letters after the `@` and show nothing, rather than "No accounts found", when a search has no results.

  Add `configureActorSearch` to choose the account search for a whole app: `actorSearchProviders.bluesky` (default), `actorSearchProviders.waow`, any `{ host }` with the typeahead endpoint, or a function. `createActorSearch()` without a `host` follows it.

## 0.14.0

### Minor Changes

- fe13c1e: `NestedComments` is now a thread view: replies hang from a line under the post they answer, a comment's line folds its replies, and branches that are deeper than `maxDepth` or were not loaded link to the rest. Apps can render their own post body and actions with the `content` and `actions` snippets and route links with `postUrl` and `profileUrl`; `comments` accepts any type extending `PostData`. A comment's name now links to the author and its timestamp to the post, shown as relative time.

  `PostContent` lays images out in up to four tiles and opens them in the photo viewer instead of a new tab, keeps a video's aspect ratio, loops GIF-style clips, and shows the author's avatar on quoted posts. `PostData` video embeds take `aspectRatio` and `gif`.

  `PostData.replies` left undefined now means the replies were not loaded, and a non-zero `replyCount` then shows a link to them. Set `replies: []` for comments whose replies were loaded.

## 0.13.2

### Patch Changes

- 8461bc4: `EventView` takes recording subtitles from `data.vod.subtitlesUrl` instead of a hardcoded `/vods/{rkey}-karaoke.vtt` path.

## 0.13.1

### Patch Changes

- eccaa77: Link conference talks stored in another repo to their own author's event page.

## 0.13.0

### Minor Changes

- 8eb167a: Event descriptions show a Bluesky post linked on its own line as the post itself (also for mu, Blacksky and Witchsky links). `RichText` takes `embedLink` and a `linkEmbed` snippet for this, and Profile links become a small profile card. `parseSocialPostUrl` and `parseSocialProfileUrl` recognize these links. Links to other event pages become event cards when `LinkedRecordsClient` supplies the new optional `getEvent`.

  Event comments leave out replies that carry a moderation label, including on a quoted post; `hasModerationLabel` is exported for the same check elsewhere.

  Semble collections can be linked to events: `SembleCollectionPicker`, `SembleCollectionView`, the `@atmo-dev/kit/semble` entry with `createSembleXrpcClient`, and optional `getSembleCollection`/`listSembleCollections` on `LinkedRecordsClient`. Events show them in a Collections tab.

## 0.12.0

### Minor Changes

- cab16d1: Event recordings and live streams play in the kit's own player, so `plyr` is no longer a peer dependency: remove it from apps that installed it for the event UI. Event components link to the host app's routes through `urls` on the adapter (`profile`, `event`, `edit`, `talks`); the defaults are unchanged.

## 0.11.1

### Patch Changes

- 9bd48a3: Use the viewer's known RSVP status for optimistic attendee totals, even when the viewer is outside a partial attendee list. Track successful cancellation/rejoin cycles and preserve local RSVP changes when a lazy attendee load completes. Document that attendee loaders must reject failed or partial requests so the sample can be retained and loading retried.

## 0.11.0

### Minor Changes

- ceb1acc: Add options for showing and editing events that are not public. All are optional and default to the current behavior. `EventCard` takes `href`. `EventView` takes `share`: with `share={false}`, no share dialog opens after the event is created or after an RSVP of Going. `EditorAdapter.features` takes `images` and `visibility`: `images: false` removes the editor's cover image section and uploads no image, and an edit keeps existing media; `visibility: false` hides the Public / Unlisted switch and leaves the record's `preferences` unchanged (`buildEventRecord` accepts `visibility: null` for this). `EventView` and the editor's delete now use `eventData.uri` as the event's URI, so it must be the record's own URI. When it is empty, `at://<did>/community.lexicon.calendar.event/<rkey>` is built as before.

## 0.10.1

### Patch Changes

- 14ffaf7: Add `loadAttendees` to `EventView` (and `loadAll` to `EventAttendees`) so apps can render a hydrated sample of attendees and fetch the complete lists only when someone opens one. The attendee modal title now shows the RSVP count rather than the loaded length.

## 0.10.0

### Minor Changes

- ffff7e4: Export DatePicker, TimePicker, DateTimePicker, TimezonePicker, and ImageDropper from core, preserving the existing events-entry imports as compatibility aliases. Give badges and checkboxes softer corners, use a lighter default popover surface, and render profile links with the shared secondary Button.
- a13b3a3: Unify component colors around the base/accent ramps and explicit `dark:` utilities, preserving the existing appearance. Add derived 925 and 975 shades to both ramps, and ship the shared dark variant in theme.css: document light/dark classes override browser preferences, with automatic browser mode when neither is set. Popups inherit document mode normally; scoped palettes and typography are still preserved. Matrix canvas backgrounds also honor explicit classes, data-theme, and live browser-preference changes.

  Migration required: remove app-specific dark variants unless deliberately overriding Kit, apply the mode on html, and replace app-owned semantic utilities such as bg-page and text-muted and any --ui-* variable references with explicit ramp colors. The semantic color aliases have been removed. See docs/colors.md for examples.

### Patch Changes

- 043cc07: Add Select's `wrapperClass` prop so width and layout constraints include its dropdown arrow, while `class` continues to style the native field.

## 0.9.0

### Minor Changes

- 466040d: Add the framework-free `@atmo-dev/kit/urls` entry with `safeHttpUrl` for credential-free HTTP(S) destinations and `safeLinkHref` for root-relative paths, fragments and intentional mail/phone navigation. Reuse the shared validator in rich text, social content, event links and locations, and legal links. Existing `safeWebUrl` exports remain aliases for compatibility. These helpers validate rendered destinations, not server-fetch/SSRF policies.
- 466040d: Add AccountMenu for signed-in sidebar footers, with an avatar trigger, Go to profile and Sign out actions, keyboard navigation and inherited portal theming.

### Patch Changes

- 466040d: Validate event record links and imported events' external RSVP URLs as credential-free HTTP(S) destinations before rendering. Omit unsafe links during SSR as well as client rendering; do not rely on target="_blank" to neutralize executable schemes. Preserve equivalent and exact duplicate link entries without using their normalized URLs as Svelte keys, avoiding client-rendering crashes.

## 0.8.0

### Minor Changes

- e25c447: Add `configureAtproto({ appview, cdn })` to `events-data`, so event comments, actor search in the Bluesky composer and image URLs can use services other than Bluesky's public AppView and CDN.
- e25c447: Render Markdown with AT Protocol facets in event descriptions and other rich text. Add `@atmo-dev/kit/richtext` with `parseRichText`, which parses CommonMark plus strikethrough, facets and detected links into a JSON `RichTextDocument` without Svelte or a DOM, and `richTextToPlainText` for previews. Parse on the server and pass `content` to `RichText`, or `description` to `EventView`, so the parser stays out of client bundles. `EventView` shares plain text in Bluesky link cards and accepts `conferenceTalkDescriptions`, which `toScheduleEvents` also takes, for plain-text talk previews. Text over 10,000 characters, with more than 1,000 Markdown delimiters or with deeply nested containers renders as plain text, keeping parsing within about 100 ms. Raw HTML is shown as written, images are not loaded and only HTTP(S) links are kept; `RichText` validates documents again when rendering. Plain-text `RichText` usage is unchanged, except that facets without a usable destination no longer split the text.

### Patch Changes

- e25c447: Fix a denial of service in link detection. `@atcute/bluesky-richtext-parser`'s `tokenize` backtracks heavily on runs of `*`, so a short event description, profile bio or post could block rendering for minutes. Plain-text link, mention and hashtag detection in `RichText`, profiles, the event editor and the Bluesky composer now uses a linear scanner with the same rules, exported as `detectTokens` from `@atmo-dev/kit/richtext`. Rich text renderers also cap nesting in untrusted documents.

## 0.7.2

### Patch Changes

- 14e83d3: Fix the timezone picker crashing in Safari when the browser's timezone list already includes UTC. Allow intermediate end-time edits without immediately resetting the field; validate the time range when saving events or creating recurring copies instead. Preserve automatic end-time adjustment when the start moves past it.

## 0.7.1

### Patch Changes

- 0dd5c1c: Fix stored XSS in event descriptions by removing Markdown/HTML rendering and the regex sanitizer fallback. Descriptions now render as escaped plain text and validated AT Protocol facet links, preserving line breaks. Existing Markdown and HTML syntax is displayed literally; stored records are unchanged. Unfaceted descriptions retain plain-text link, mention and hashtag detection.

  Add a shared `RichText` component for post text and event descriptions. Validate untrusted facet shapes, feature types, UTF-8 boundaries and overlapping ranges; reject executable and credential-bearing link destinations. Remove the unused `marked` and `dompurify` dependencies.

## 0.7.0

### Minor Changes

- ea07306: Allow IconRail items to choose a Button variant, including filled primary creation actions in desktop rails, mobile bars and drawers. Existing navigation keeps its ghost styling by default.

### Patch Changes

- ea07306: Support external event posters from `poster.url` and named `Event Image` URIs as a fallback after native event media. Export `getEventExternalImage` for app-owned embeds and previews.

## 0.6.0

### Minor Changes

- 2de5538: Add the unstyled AtTags head component and server-safe @atmo-dev/kit/at-tags entry with AtTagMetadata, AtTagRecordRef and recordAtTags. Document the AT Tags draft's four standard relationships, record and identity URI shapes, and SvelteKit adoption without app-owned routing or identity-resolution policy.

## 0.5.0

### Minor Changes

- 9a276da: Move the shared event UI from @atmo-dev/events-ui into @atmo-dev/kit/events, including the editor, event cards and views, RSVPs, conference schedules, themes, calendar helpers and browser tests. Add a server-safe events-data entry point and an explicit events/editor record-building API. Keep event components out of the main Kit barrel and map/player dependencies as optional peers.

## 0.4.0

### Minor Changes

- cdee2f3: Use accessible icon/count links for comment replies, reposts, and likes. Preserve repost counts from AppView, support gallery and non-post record embeds (feeds, lists, starter packs, and labelers), and distinguish unavailable quoted posts. Keep quoted-post links on the preferred social client and provide a fallback for unknown embed variants. Add click-to-load YouTube and autoplaying, control-free Klipy GIF players with an extensible, app-configurable external-embed provider registry. Klipy supports pausing and respects reduced-motion preferences.
- cdee2f3: Add provider-neutral PhotoGrid and fullscreen PhotoLightbox, plus callback-driven GrainAlbumPicker, GrainAlbumView and StreamplacePicker. Export framework-free Grain/Streamplace URL helpers and a normalized GrainClient contract with the current Grain.social XRPC implementation. Apps retain sessions, routes, persistence, caching and moderation policy; a future atmo.pics/Contrail provider can implement the same read contract.

### Patch Changes

- cdee2f3: Use a native horizontal scroll-snap track in the shared PhotoLightbox so photos follow touch and trackpad movement continuously, with inertia and looping. Support direct mouse/pen dragging, preserve native pinch zoom and reduced-motion preferences, and prevent drag-generated backdrop clicks. Keep keyboard, arrow, Escape, focus-restoration and bind:index behavior, including viewport resizing and replaced photo lists. No new dependency or consumer API changes.

## 0.3.0

### Minor Changes

- e7fe970: Add a reusable social-client picker and a dedicated public social.atmo.actor.preferredClient lexicon, with framework-free record validation and URL helpers. UserProfile can open the viewer's preferred client. Add a shared post-URL helper and let NestedComments use the preferred client for author, reply and like links, including nested replies.
- e7fe970: Add a shared read-only UserProfile with banner, avatar, pronouns, safely linkified plain-text bio, modern Bluesky profile links with optional safe icons, optional metrics, a Bluesky profile link, and app-owned action slots. Support app-owned metrics in place of Bluesky counts. Keep header actions below the cover while the avatar overlaps it. Reserve a neutral cover frame during loading, prioritize its image, and fall back to the no-cover layout on errors. Export profile types and a public AppView data adapter. Render untrusted content safely in both SSR and client rendering without interpreting HTML.

## 0.2.1

### Patch Changes

- 544ca84: Preserve literal DIDs in Bluesky post, comment, profile, and mention URLs. Fix reply links rejected by Bluesky because DID colons were percent-encoded, including did:web accounts.

## 0.2.0

### Minor Changes

- 9e98f57: Add LegalDocument, LegalFooter, and framework-free legal authoring helpers. Footer destinations are individually optional/toggleable, including reporting and source; contextual report actions remain app-owned. Generate draft document snapshots for app review rather than changing deployed policy text at runtime on Kit updates. Add a focused /legal preview separating visitor-facing pages from authoring configuration.
- 9e98f57: Add ReportDialog with standard report reasons, optional details, pending/success/error states, and a signed-out sign-in/email fallback. Apps supply authentication state, canonical subject links, the report mailbox, and submission/sign-in callbacks; no app session or moderation service is imported by Kit.

## 0.1.0

### Minor Changes

- 5409867: Export SignupPermissions, a signup permission dialog with app-supplied permission choices and a signup callback. Share the permission rows with LoginForm so selection defaults, icons, accessibility, and required-permission locking stay consistent. Required checkboxes retain the regular native checked appearance without pointer or label hover activation.

### Patch Changes

- 5409867: Accept handles or DIDs in LoginForm and LoginDialog. Preserve DID case and percent encoding, validate identifier syntax, and skip/cancel handle typeahead for DID inputs. Keep identifiers intact through permission review and callbacks without inventing actor data or recent-account records. Export normalizeIdentifier and isValidIdentifier while retaining the handle-only helper contracts.
- 5409867: Replace the BookHive mark in the login app-logo row with the supplied mu.social logo, optically sized to match the neighboring marks.
- 5409867: Load Figtree’s variable italic face alongside its upright face so emphasized text renders correctly even when consumers disable synthetic font styles.
- 5409867: Shorten the permission-review description in LoginForm and LoginDialog to “Choose what this app can access.” Required permissions remain selected and locked, using the same native checked appearance as optional permissions rather than a faded disabled state, with no pointer hover effects. Show the selected account’s avatar inline between “Logging in as” and its identifier, using a compact size and omitting the handle’s @ prefix. Manually entered identifiers continue to display without a fabricated avatar. Simplify the input label and placeholder to “Your handle” and “Handle” while retaining DID sign-in support and validation.
- 5409867: Refresh open modal and popover themes when the system color scheme changes, and remove the media-query listener when theme observation ends.

## 0.0.2

### Patch Changes

- 5cb283b: - Add `PageTitle` for server-rendered and reactive page titles, with a site-name fallback.
  - Align `IconRail` and `WorkspaceSidebar` responsive behavior with Tailwind's `sm` and `md` breakpoints.
  - Remove unused `action-hover` and `on-action` theme aliases.
  - Simplify the README and add automated, Changesets-based releases through GitHub Actions.
