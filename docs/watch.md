# Films and shows

Reviews, ratings, posters and lists from [atmo.watch](https://atmo.watch), stored in Popfeed's
records (`social.popfeed.feed.review`, `.list`, `.listItem`). Kit holds no session and no
TMDB access: apps own sign-in, indexes, title data and writing records.

| Import                     | Contents                                                                     |
| -------------------------- | ---------------------------------------------------------------------------- |
| `@atmo-dev/kit/watch-data` | Record and view types, write plans, ratings, lists, images, links. No Svelte |
| `@atmo-dev/kit/watch`      | The same, plus stars, posters, review and list cards and the review embed    |

## Data

```ts
import { REVIEW_COLLECTION, reviewFromRecord } from '@atmo-dev/kit/watch-data';

// From `com.atproto.repo.listRecords` for REVIEW_COLLECTION, or an index.
const review = reviewFromRecord({ uri, did, value }, { handle }); // undefined for books, music…
```

- `mediaIdentityOf(record)` is the film or show a record is about (`movie` or `tv_show` and a
  TMDB id), and undefined for any other kind of work.
- `reviewFromRecord(record, author?)` makes a `ReviewCardModel`. The title is empty when the
  record does not name it: Popfeed's own records may hold only the TMDB id, and the app looks
  the title up. The poster is the record's `poster` blob from the CDN (`configureAtproto({ cdn })`),
  else its `posterUrl` when that is on `image.tmdb.org`; any other host is left out, so that
  viewers never load a picture from a server the author picked.
- Ratings are whole numbers from 1 to 10, shown as half stars; 0 is a review without a rating.
  `ratingStars`, `ratingLabel` and `starText` show them; `normalizeRating` reads one from a record.
- Lists: `isWatchlist`, `isWatchedList`, `defaultWatchedListName`, `isFavoritesList` and
  `pickFavoritesList` (the newest of several), `FAVORITE_SLOTS`. `planFavorites` and
  `mergeItemOrder` plan the writes that change the favourite four; the app writes them.
  Pass all ordered film and show items to `planFavorites`, including duplicates. The first
  four distinct works are shown. The plan removes duplicate records, keeps later works
  and reuses their URIs when promoted. Pass all original managed URIs to `mergeItemOrder`.
  Do not apply this deduplication to ordinary lists.
- Images: `posterUrl(image, size)`, `backdropUrl`, `stillUrl`, `tmdbProfileUrl` and `logoUrl` give
  `image.tmdb.org` URLs for a TMDB path, or a picture's own URL. `recordPoster(did, value)` and
  `posterBlobUrl(did, blob)` read a record's picture.
- `mediaKey`, `slugify`, `mediaCanonicalPath`, `parseTmdbId`, `parseMediaRouteKind`,
  `toMediaRouteKind` and `yearOf` are atmo.watch's title paths and keys.
- `loadAtmoWatchReview({ actor, rkey }, { fetch })` reads a review from atmo.watch's public
  index, with like and comment counts. It works in the browser: it contacts only atmo.watch and
  the AppView.
- `loadWatchReview({ actor, rkey }, { fetch })` reads a review from its author's PDS. That is a
  server the author controls, and for a `did:web` their own domain: call it on the app's server.
- Both resolve to null for a missing review, one that is not about a film or show, one without
  a title, and one that labels itself. Moderation fails closed: a review shows only when the
  AppView (`configureAtproto({ appview })`) knows its author by the same DID and gives them no
  moderation label, so a suspended account's review does not show. They throw when that could
  not be found out, and after `timeout` (3000 ms by default).

## Planning writes

Watch's server commands and a browser client can use the same `watch-data` functions.
Pass the signed-in DID, a `LogMedia` (`MediaIdentity` with optional `posterUrl`), `now` in
milliseconds, and **complete, successful reads**. `lists`, `items` and `reviews` are arrays of
`WatchRecord<PopfeedList>`, `WatchRecord<PopfeedListItem>` and `WatchRecord<PopfeedReview>`
(`{ uri, cid, value }`). Items and reviews can be limited to the title. Validate records and
use full PDS values, not card models. Finish pagination; never turn a failed lookup into `[]`.
Kit checks the URI owner and collection, record type, list membership and media identity.
Keep unknown fields when validating: dropping them would hide data from conversion checks.
`LogMetadata.releaseDate` must be a Popfeed datetime. Convert a TMDB calendar date to UTC
midnight (`1999-03-31T00:00:00.000Z`) or omit it. Supply the actual title and genres; fresh
metadata takes precedence over existing fields.

```ts
import {
	REVIEW_COLLECTION,
	buildReviewRecord,
	buildListItemRecord,
	planRating,
	planWatchlist,
	resolveWatchlist
} from '@atmo-dev/kit/watch-data';

const context = { did, media, now: Date.now(), lists, items };
const plan = planRating({ ...context, reviews, rating, today });
if (plan.conflict) {
	app.showConflict(plan.conflict);
} else if (plan.review || plan.watched) {
	const existing = plan.target?.value;
	const metadata = await app.loadMetadata(media); // LogMetadata, including title, genres and backdrop
	const poster = plan.uploadPosterUrl ? await app.uploadPoster(plan.uploadPosterUrl) : plan.poster;
	if (plan.review) {
		const record = buildReviewRecord({ media, metadata, poster, existing, log: plan.review });
		if (plan.target && existing?.$type === REVIEW_COLLECTION)
			await app.put(plan.target.uri, plan.target.cid, record);
		else await app.create(record);
	}
	if (plan.watched) {
		const { list, addedAt, completedAt } = plan.watched;
		const destination = 'uri' in list ? list : await app.create(list);
		await app.create(
			buildListItemRecord({
				media,
				metadata,
				poster,
				existing,
				addedAt,
				completedAt,
				listUri: destination.uri,
				listType: destination.value.listType
			})
		);
	}
	for (const entry of plan.remove) await app.remove(entry.uri, entry.cid);
}
```

`today` is the viewer's validated local `YYYY-MM-DD`. Stars (integers 1–10) go on the
newest diary entry, or a new review plus a watched marker if needed. Converting an unrated
log creates the review before deleting the item. Zero clears only the latest rated entry:
text stays as a review, otherwise the watch becomes an unrated log and replaces plain markers.
An older rating can become current. `watchedItemDates` and `isWatchedMarker` distinguish a
marker (equal timestamps or no completion date) from a diary log. The log writer uses the
name `Watched Movies` or `Watched Shows`, not just any list of type `watched`.

**Safety differences from Watch:** Marker classification is not permission to delete. Kit
keeps markers with notes, progress, unknown top-level fields or unknown identifier keys. It refuses to promote enriched logs
(`item-data`) or convert blank reviews with tags, rewatch flags, cross-posts, facets,
spoilers or unknown fields (`review-data`). A conflicting typed list with the default
name is never used; without a compatible destination this yields `list-type`. Stop on
conflict and show the user what needs resolving; do not silently retry with fewer fields.
Pass `plan.target?.value` as `existing` to **both** builders. In-place review edits keep
extensions. Conversions carry shared identifiers, artwork and optional media metadata,
not collection-specific fields. Extra identifiers survive; an optional `identifiers.$type`
is retagged for the destination collection only on conversion. Validate the built record
against the destination schema before writing it or removing any originals.

```ts
const change = planWatchlist({ ...context, selected });
if (change.kind === 'conflict') {
	app.showConflict(change.reason);
} else if (change.kind === 'remove') {
	for (const item of change.items) await app.remove(item.uri, item.cid);
} else if (change.kind === 'add' || change.kind === 'create') {
	const prepared = await app.prepare(media); // { metadata, poster? }
	const result = await resolveWatchlist({
		...context,
		load: () => app.reloadListsAndItems(),
		create: (value) => app.create(value) // returns { uri, cid, value }
	});
	if (result.kind === 'conflict') {
		app.showConflict(result.reason);
	} else if (result.kind === 'add') {
		await app.create(
			buildListItemRecord({
				media,
				...prepared,
				listUri: result.list.uri,
				listType: result.list.value.listType,
				addedAt: new Date().toISOString()
			})
		);
	}
}
```

Watchlists prefer the matching movie/show type, then `watchlist`, then an untyped name
containing “watchlist”; oldest key wins within each group. Adding skips existing membership;
explicit removal targets all matching owned copies unless one carries notes, progress,
status, a completion date or unknown top-level fields (`item-data`, nothing removed).
Unlike automatic watched-marker cleanup, explicit removal does not check for unknown keys
inside `identifiers`. Inspect those before deleting if your app needs to preserve them.
`resolveWatchlist` is for adds only. It rechecks before and
after creating a missing list, propagates errors and never writes an item itself. Unlike
Watch, Kit never falls back to a stale create response: if the authoritative reload shows no
compatible list, `list-changed` means stop and reconcile the list creation before proceeding.
This converges when concurrent creates are visible, not a lock or an exactly-once guarantee.

The `app` calls above are placeholders. Apps own OAuth, authorization, input/date and media
URL validation, TMDB, blob uploads, record keys, PDS I/O, index notifications, caches and UI.
Use `swapRecord` with the supplied CID for every update/delete. Verify created URIs and stop
on failure. Serialize changes per title; on conflicts or uncertain writes reload and reconcile
what landed before retrying. Don't blindly create replacements again or repeat a clear on the
next older rating. These plans are not transactions.

## Links

`parseWatchLink(url)` reads an atmo.watch link: a review (`/profile/<actor>/review/<rkey>`), a
title (`/movie/<id-slug>`, `/tv/<id-slug>`) or a list (`/profile/<actor>/list/<rkey>`).
`parseReviewLink(value)` takes a review wherever it is: on atmo.watch, on Popfeed
(`https://popfeed.social/review/at://…`) or as an at-URI.

The cards lead to atmo.watch by default. `links` replaces any of `media`, `profile`, `review`
and `list`; `watchLinks('')` gives atmo.watch's own paths, for use inside atmo.watch.

```svelte
<PosterCard {item} links={{ media: (media) => `/title/${mediaKey(media)}` }} />
```

## Components

```svelte
<script lang="ts">
	import { PosterGrid, ReviewCard, type ReviewLikes } from '@atmo-dev/kit/watch';

	const likes: ReviewLikes = {
		like: (review) => myApp.like(review.uri), // resolves with { uri }
		unlike: (review, likeUri) => myApp.unlike(likeUri)
	};
</script>

<ReviewCard {review} viewerDid={viewer?.did} {likes} onsignin={() => (loginOpen = true)} />
<PosterGrid items={favourites} />
```

- `Rating`, `RatingInput` (bindable `value`) and `RatingSummary` (the spread of ratings, and
  friends' average) show ratings. `RatingInput`'s `onchange` fires for every step, as each arrow
  key picks a value: while saving one, set `busy`, not `disabled`, which takes the keyboard off
  the stars.
- `PosterCard` is a poster that leads to its title, with optional stars over it; `PosterGrid`
  lays them out. `PosterPlaceholder` stands in for a missing poster.
- `ReviewCard`: text marked as spoilers stays covered until it is pressed. `onopen` makes the
  date a button that opens the full review; a click elsewhere on the card and the spoiler cover
  open it too. Without `likes`, and for a signed-out viewer (no `viewerDid`) without `onsignin`,
  it shows only how many likes there are. The heart shows at once and goes back when a call
  rejects; a signed-out viewer gets `onsignin`.
- `ListCard` shows a list as a strip of its first posters.
- `actions` on `PosterCard` and `PosterGrid`, and `posterActions` on `ReviewCard`, wrap the
  poster in the app's own controls: render the snippet they pass.

## Review links

```ts
import { defaultLinkEmbeds, setLinkEmbeds } from '@atmo-dev/kit';
import { watchReviewLinkEmbed } from '@atmo-dev/kit/watch';

setLinkEmbeds({ embeds: [watchReviewLinkEmbed(), ...defaultLinkEmbeds] });
```

`watchReviewLinkEmbed()` shows links to a review on atmo.watch or Popfeed, and a line that is a
review's at-URI, as a card: poster, title, year, stars, the start of the text with spoilers
covered, and the author. It leads to the review on atmo.watch (`href` changes that).

Every viewer's browser reads the review as soon as the card is shown (in a chat, the moment the
message arrives). So by default it reads atmo.watch's public index with `loadAtmoWatchReview`,
and never a server the review's author controls: those could log the address of everyone who
saw the link. The record holds the title, rating and poster, and the poster comes from the
image CDN or TMDB's image server. Pass `load` to read from the app's own index or server
instead, such as an endpoint that calls `loadWatchReview`, with a cache. While loading, and when
there is nothing to show, the link stays a link.
