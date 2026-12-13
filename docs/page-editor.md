# Page editor core

`@atmo-dev/kit/page-editor/core`: the headless page.atmo editor. Plain TypeScript, no runes, no
DOM at module top; runs in the browser, in Workers and in Node.

## The editor

```ts
import { createPageEditor } from '@atmo-dev/kit/page-editor/core';

const editor = createPageEditor(host, doc);
editor.subscribe((snapshot) => render(snapshot)); // { doc, selection, canUndo, canRedo, saving, dirty, writable, lastSave }
editor.run('editCard', { page: rkey, node: id, settings });
const drag = editor.transaction(); // one undo step
drag.run('setCell', { page: rkey, node: id, arrangement: 'wide', cell });
drag.commit();
editor.undo();
await editor.save();
```

Every change is a command: a pure function `(doc, args) → { doc, inverse, tasks }`
(`applyCommand`). The document is never changed in place; untouched pages and nodes stay the same
objects. Applying `inverse` gives back the old document exactly, tasks included.

| Command                                                      | What                                                                  |
| ------------------------------------------------------------ | --------------------------------------------------------------------- |
| `insertNode`, `removeNode`, `moveNode`, `replaceNode`        | Nodes and their pending tasks                                         |
| `setCell`, `setCells`                                        | Grid cells; `setCells` sets them exactly (inverses)                   |
| `editCard`                                                   | New settings through the card type's `write`, written as a difference |
| `setStyle`                                                   | The look only: `surface`, `color`, `rotation`, `width`, and `label`   |
| `addSection`, `moveSection`                                  | Top-level sections                                                    |
| `addPage`, `removePage`, `restorePage`, `setPage`, `setHome` | Pages; `removePage` keeps the stored CID for `restorePage`            |
| `setNavigation`, `setTheme`, `setSite`                       | The site record                                                       |

New ids come in as arguments (`editor.freeId(page)`, a TID for pages), so commands replay. Undo
is off while a save writes; edits made meanwhile stay `dirty` and are saved next time.

## Selection and clipboard

```ts
editor.select(selectNode(editor.get().selection, rkey, id, 'toggle'));
const data = copySelection(doc, selection); // { 'application/x-page-atmo+json', 'text/plain', 'text/html' }
const payload = readClipboard(event.clipboardData.getData(CLIPBOARD_MIME));
editor.runAll(
	pasteNodes(doc, payload, { page: rkey, parent, index }, { canFetchExternal, blobUrl }).calls
);
editor.run(...pasteUrl(doc, text, { page: rkey, id: editor.freeId(rkey) }, host.cards));
```

Pasted nodes get new ids (`links` → `links-2`) and keep their pending tasks. Blobs of another
repository become `uploadImage` tasks when the host can fetch external images, else they are
dropped and the node keeps its link. A dropped image file becomes an image card from its `blob:`
URL, which the save reads in the browser. `removeSelection` gives the commands for Delete.

## Grid layout

Grids whose rows are square and whose columns are 8 in both arrangements (`isEditableGrid`) are
arranged as Blento arranges them. `setCell` in the editor pushes other cells out of the way and
compacts upwards; while the narrow arrangement is the mirror of the wide one (or the other way
round), the other follows. Which one leads is read from the layout (`leadOf`), never stored.

| Export                                                                               | What                                                                                      |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `fixGridFor()`                                                                       | The editor's default `fixGrid`; pass `fixGrid: null` to `createPageEditor` to turn it off |
| `cellsOf(grid)`, `withCells(grid, items)`                                            | A grid's cells as items (`x/y/w/h` wide, `mobile*` narrow) and back                       |
| `fixCollisions`, `fixAllCollisions`, `compactItems`, `sanitizeBounds`, `hasOverlaps` | Collision handling on items                                                               |
| `mirrorLayout`, `mirrorItemSize`, `editedOnOf`, `leadOf`, `shouldMirror`             | Arrangements                                                                              |
| `setPositionOfNewItem`, `findValidPosition`                                          | Where a new card goes                                                                     |

The collision resolution is react-grid-layout's, vendored without React (MIT).

## Pages, navigation and sections

Blento's page and section edits run on a mutable draft and become commands, so they undo and
replay like everything else:

```ts
import { addPage, editCalls, startSite } from '@atmo-dev/kit/page-editor/core';

const doc = blankDocument(did, tid()); // a new site; `isBlank(doc)` until the first page is chosen
editor.runAll(editCalls(editor.get().doc, (draft) => startSite(draft, 'posts', tid())).calls);
editor.runAll(
	editCalls(editor.get().doc, (draft) => addPage(draft, { title: 'About', path: '/about' }, tid()))
		.calls
);
```

| Area               | Exports                                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages              | `startSite` (Posts stores `preset: 'list'`), `addPage`, `deletePage` (with its post page), `setDraftHome`, `checkDraftPath`, `PAGE_KINDS`, `FIRST_KINDS` |
| Menu               | `toggleNavigation`, `moveNavigation`, `renameNavigation`, `removeNavigation`, `addExternal`, `externalLink`                                              |
| Post pages         | `postLists`, `openPostsHere`, `openPostsElsewhere`, `readItemLook`, `writeItemLook`                                                                      |
| Sections           | `newSection`, `addDraftSection`, `moveDraftSection`, `removeDraftSection`, `sectionKind`, `setWidth`, `prepare`                                          |
| Links, lists, text | `newLink`, `addLink`, `changeLook`, `setFields`, …; `setSource`, `setCount`, `setView`; `writeText`                                                      |
| Look               | `readLook`, `setPreset`, `setColor`, `setScheme`; `readSettings`, `writeSettings`                                                                        |
| What a site uses   | `capabilities(doc)`: sections, section kinds, pages, menu, item pages, card styles, custom layouts, theme                                                |

Sections have no headings: `setStyle` refuses a `label` on a top-level node (a heading is a
Heading card). Stored section labels are kept, and can be removed.

## Saving

```ts
import { saveDocument } from '@atmo-dev/kit/page-editor/core';

const { result, saved } = await saveDocument(host, doc);
if (result.error?.kind === 'conflict') {
	// Reload, or Overwrite: saveDocument(host, doc, { swapTo: { 'page.atmo.page/<rkey>': cidJustRead } })
}
```

`saveDocument(host, doc, options?)` never throws for a refused or failed save. It works on a copy
of `doc` and returns it as `saved` (CIDs updated, tasks done). In order:

1. **Gates**, before anything is written: the host has `repo.putRecord` (`readOnly`), `canWrite()`
   says yes (`canWrite`; a rejection counts as no), the viewer is signed in and is `doc.did`
   (`owner`), and a site that is not stored yet is refused over legacy `app.blento.*` records
   unless the host has `legacy` (`legacy`). The legacy check reads `app.blento.page` and
   `app.blento.card` with `limit: 1`; `doc.origin` alone is not trusted.
2. **Tasks** in `TASK_ORDER`: handles, image uploads, re-typed blobs, the site icon, drawings,
   videos. An unusable source simplifies the node and is listed in `result.simplified`; a failure
   the page cannot do without stops the save before any write.
3. **Checks** of every record it will write: `recordIssues` (lexicon, budget, link schemes, SVG,
   same repository) with `host.forbiddenRecords`, the home page, paths and the menu.
4. **Writes**: changed pages with `swapRecord`, then `site/self`, then deleted pages (with
   `swapRecord`). Every write names `repo: doc.did`, checked against the viewer before each call.
5. `host.afterSave(result)` when something was written. Its errors are logged only.

`result.error.kind`: `blocked` (a gate, with `reason`), `invalid` (with `problems`), `task`,
`conflict` (`pages`, `site`), `write`. `result.pending`: the document changed while the save ran.

| Host member            | Without it                                         |
| ---------------------- | -------------------------------------------------- |
| `repo.putRecord`       | Read-only: every save is `blocked: readOnly`       |
| `repo.deleteRecord`    | Deleting a stored page stops the save              |
| `repo.uploadBlob`      | Images stay links; a drawing stops the save        |
| `images.fetchExternal` | `http(s)` images stay links                        |
| `images.copyOwnBlob`   | Re-typed blobs and videos are skipped as `missing` |
| `images.prepare`       | Images are uploaded as they are                    |
| `canWrite`             | Always allowed                                     |
| `legacy`               | Legacy sites are refused                           |
| `afterSave`            | Nothing after a save                               |

`data:image/*` and `blob:` image URLs are read by the core; they never reach a hook.

Hosts throw `PageSaveError` for a refusal the person should see; a `409` or `InvalidSwap` error is a
conflict.

`saveSite(doc, io, options?)` is the pipeline without the host (a `SaveIO`, as `FakeRepo`
implements); `markStored(doc)` once after reading a document, so only changed records are written.

## Card types (pure halves)

The core pack's pure card halves: one `CoreCardType` (a `PureCardType`) per card kind of Blento's
page.atmo editor, without views.

```ts
import {
	coreCardForNew,
	matchCoreCard,
	newCardNode,
	applyCardEdit
} from '@atmo-dev/kit/page-editor/core';

const type = coreCardForNew('link', settings); // the type a new card of this kind is
const made = newCardNode(type, settings, { id, page: rkey, did }); // { node, tasks } or { error }
const open = matchCoreCard(node, { did, tasks }); // the type a node is; undefined: cell only
applyCardEdit(node, { type: open, before: open.read(node), after: next, did, page: rkey });
```

| Export                               | What                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `coreCardTypes`                      | Every type, in Blento's order: `type`, `level`, `match`, `read`, `write`, `fields`, `create`, `size`, `csp`, `meta` |
| `matchCoreCard(node, ctx?)`          | The type a node reads as. Pass the save's pending `tasks` when a reading depends on them                            |
| `coreCardForNew(cardType, settings)` | The type a new card of a legacy card type is (a Germ link is `germ`)                                                |
| `newCardNode(type, settings, opts)`  | The whole node for a new card, and its tasks                                                                        |
| `applyCardEdit(node, edit)`          | Writes the difference between two settings into the node; unknown fields stay. Returns the tasks to drop and add    |
| `readCard(node, ctx)`                | The kind, legacy card type and settings of a node                                                                   |

For a renderer, `@atmo-dev/kit/page-cards/match` has `matchCard(node)` (kind, legacy card type,
settings and level) and `readCard` without the card types' writes: about 6 KB gzipped, where
`matchCoreCard` from this entry also pulls in the drawing renderer (about 29 KB).

Settings are Blento's card vocabulary (`cardData`), so its settings components keep working.
`write` never sets `id`, `placement` or the look (`label`, `style.surface`, `style.color`): those
are the core's. `level: 'look'` types (lists, groups, documents, feeds) have no `write`.

## Drafts and conflicts

Unsaved edits are kept per page in `host.drafts` (IndexedDB in a browser), keyed by the site's DID
and the record key, with the CID they started from and the commands that made them. Transactions
enter the log on commit, not while dragging. Undo and redo update the log even after it has been
flushed. A successful save acknowledges the edits it started with, including temporary images
converted to uploaded blobs. Later edits remain drafts on the newly stored CIDs. Await
`editor.drafts.flush()` before deliberately tearing down the editor.

Pages linked by a cross-page move restore as one undo step. If one of their bases has changed,
the whole group waits for Reapply. Reapplying one member handles the linked records together;
a move that cannot run leaves their drafts intact rather than editing a different card.

```ts
const editor = createPageEditor(host, await load());
const { stale } = await editor.restoreDrafts(); // drafts on their base are applied as unsaved edits

const result = await editor.save();
if (result.error?.kind === 'conflict') {
	// Reload: read the site again; drafts on their base come back, the rest are stale.
	const { stale } = await editor.reload(load);
	for (const draft of stale) {
		const { dropped } = await editor.reapply(draft); // "Reapply your changes"; dropped: targets that are gone
	}
	// …or Overwrite: save over the other version, swapping on the CIDs read now.
	await editor.overwrite();
}
```

No per-node merge: Reapply replays the page's commands onto the new version and lists those whose
target is gone. Without `host.drafts`, drafts live in memory: Reload keeps them, a page reload does not.

## For host endpoints

| Export                                                      | What                                                                                                                    |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `parseSafeUrl(url)`                                         | Throws unless `https:`/`http:`, no credentials, no private, local or IPv6-literal host. Fetch with `redirect: 'manual'` |
| `readLimited(response, limit, signal?)`, `readLimitedBytes` | The body, at most `limit` bytes, before `signal` aborts                                                                 |
| `prepareCopy(bytes, as)`                                    | What `copyOwnBlob` uploads for an own blob: the type from the bytes, SVGs checked and re-keyed                          |
| `blobCid(bytes)`                                            | The CID a PDS gives these bytes                                                                                         |

## Tests

`FakeRepo` is an in-memory repository with `swapRecord` and PDS blob semantics. `repo.host()` is a
`PageHost` over it, signed in as the owner, with no optional hook set.
