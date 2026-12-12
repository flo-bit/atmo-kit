# Viewer interactions

The data entries below work without Svelte, a server or a global session. Use **one adapter per sign-in**, not one per DID across logins. Discard its state on logout, including when the same account signs back in. These are public repository records; they do not implement private Spaces writes.

## Connect the viewer's PDS

For example, replace the graph bookkeeping in Social's `apps/blog/subscriptions.svelte.ts` with two `ArticleGraph` instances. The app supplies its own authenticated `get` and `post`, timeouts and permission checks:

```ts
import { ArticleGraph, type ArticleGraphAdapter } from '@atmo-dev/kit/articles-data';

// Capture these once, after authentication. Invalidate generation on every account change.
const did = session.did;
const generation = session.generation;
const current = () =>
	session.generation === generation && session.did === did && requestAccount() === did;
const pds: ArticleGraphAdapter = {
	did,
	current,
	changed: invalidateViews,
	list: (input) => get('com.atproto.repo.listRecords', input),
	get: (input) => get('com.atproto.repo.getRecord', input),
	create: (input) => post('com.atproto.repo.createRecord', input),
	delete: (input) => post('com.atproto.repo.deleteRecord', input)
};
const subscriptions = new ArticleGraph('publication', pds);
const recommendations = new ArticleGraph('document', pds);
await subscriptions.load();
await subscriptions.set(publicationUri, true);
```

Bind the transport to that account too: recheck `current()` immediately before dispatch after **any** authentication wait, queue or retry. Forward `repo`, `collection`, `rkey`, the complete typed `record` and `swapRecord` unchanged. Return the actual URI and CID; `get` must also return `value`. A guard cannot cancel an already dispatched write. Methods reject on transport and verification errors. Catch in the app, ignore obsolete sessions and map errors to notices, retries or sign-in. `changed()` is an optional synchronous, nonthrowing invalidation callback, not a persistence hook. In a Svelte wrapper, update a revision rune and read it before deriving a view; class fields are not runes.

### Standard.site — `@atmo-dev/kit/articles-data`

Use `publicationUri`, `documentUri`, `validArticleSubject` and `articleGraphBySubject` for standalone reads. `loaded`, `has(uri)`, `busy(uri)` and `subjects` replace the graph selectors (new subscriptions first). Keep the sign-in button, failed-read retry policy and feed selection in Social. Capture the desired boolean **before** calling `set`. Concurrent loads share a scan. A failed write rolls back remaining entries and requires a fresh scan before another mutation. Duplicate matching records are removed by CID; a missing CID requires a fresh URI and subject match. Preserve the `.error` code `InvalidSwap` or `RecordNotFound` on PDS conflicts so the graph re-lists after outstanding writes settle. If reconciliation fails, `loaded` stays false. Never automatically repeat an undo against newly listed revisions.

### Watch — `@atmo-dev/kit/watch-data`

Replace `apps/watch/likes.svelte.ts` bookkeeping with `new ViewerReviewLikes(adapter)` (`ReviewLikeAdapter`: same PDS callbacks except `get`). Await `load()`, render `likes.view(review)` and pass the instance as `ReviewCard`'s `likes` only when `likes.available(review)`. Keep Social's load retry cooldown and toast. The existing card owns optimistic counts, announcements and rollback. Copies share the write; foreign, ambiguous and duplicate likes stay read-only. Like state comes from the viewer's own PDS, not an index query with viewing history. Both Watch and Standard.site stop at ten pages of 100 per collection and reject incomplete scans.

### Grain — `@atmo-dev/kit/grain`

In `apps/grain/actions.svelte.ts`, keep Social's per-viewer gallery map, visible-row observer, expiry, auth wait, proxy and permission messages. Share one `batchGrainSummaries` per sign-in. For example, with `writes` providing `did`, `current`, `changed`, `get`, `create` and `delete` as above, typed for Grain:

```ts
import { batchGrainSummaries, GrainActions } from '@atmo-dev/kit/grain';

const summary = batchGrainSummaries(async (uris) => {
	if (!current()) throw new Error('Account changed');
	return (await grainQuery('social.grain.gallery.getGalleries', { uris })).galleries;
});
const gallery = new GrainActions(uri, {
	...writes,
	summary,
	thread: (input) => grainQuery('social.grain.comment.getThread', input),
	profiles: async (actors) => (await get('app.bsky.actor.getProfiles', { actors })).profiles,
	self: () => session.profile,
	summaryMs: 120_000,
	threadMs: 30_000,
	localCommentMs: 120_000
});
```

`grainQuery` is the app's authenticated PDS proxy to `did:web:grain.social#grain_appview`. Batches and thread pages are limited to 25. Call `load()` on visibility; while unknown, omit pressed state and offer only retry on `summaryFailed`. Pass `setFavorite(!gallery.favorite)` at activation, not after a refresh. Call `comments()` on every open and `comments(true)` for the next page. Render `visibleComments(visibleComment)` with Social's live profile, block, label and muted-word checks. Private, muted, mismatched and unresolved rows are excluded before app policy. Failed first-page refresh hides old rows and prevents posting. `comment(text)` trims and validates, returns false for invalid or busy attempts, and rejects failed writes. Keep the draft until success. Without `Intl.Segmenter`, Grain reads still work but `validGrainComment` and `comment` return false; load a grapheme segmentation polyfill to enable posting on older engines. Newly posted rows survive index lag only for the configured grace period or until a server echo, including a muted echo.

For both Grain and Watch, a retry reuses the pending key to avoid creating a second key after a lost response. This does not resolve an already-committed create whose retry returns a conflict. Reconcile from the service before abandoning that state.

### Tangled — `@atmo-dev/kit/tangled-data`

Replace `apps/tangled/write.ts`'s writer body with `createStarWriter(adapter)` (`StarAdapter`: `did`, `current`, `get`, `create`, `delete`). Share one stable writer across the current sign-in’s cards and embeds. Replace it on every sign-in, even for the same DID: the writer identity scopes button lookups and pending updates. Kit already handles lookup, shared button state, optimistic updates and rollback. `StarButton` supplies the repository DID on undo; outside the button call `unstarRepo(writer, starUri, repoDid)` to verify that subject too. Generic `writer.delete(uri)` verifies ownership, collection, star shape and CID but has no expected repository DID. Legacy `RecordWriter` implementations keep their existing delete behavior.
