# Films and shows

Reviews, ratings, posters and lists from [atmo.watch](https://atmo.watch), stored in Popfeed's
records (`social.popfeed.feed.review`, `.list`, `.listItem`). Kit holds no session and no
TMDB access: apps own sign-in, indexes, title data and writing records.

| Import                     | Contents                                                                  |
| -------------------------- | ------------------------------------------------------------------------- |
| `@atmo-dev/kit/watch-data` | Record and view types, ratings, list kinds, images, links. No Svelte      |
| `@atmo-dev/kit/watch`      | The same, plus stars, posters, review and list cards and the review embed |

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
  else its `posterUrl`.
- Ratings are whole numbers from 1 to 10, shown as half stars; 0 is a review without a rating.
  `ratingStars`, `ratingLabel` and `starText` show them; `normalizeRating` reads one from a record.
- Lists: `isWatchlist`, `isWatchedList`, `defaultWatchedListName`, `isFavoritesList` and
  `pickFavoritesList` (the newest of several), `FAVORITE_SLOTS`. `planFavorites` and
  `mergeItemOrder` plan the writes that change the favourite four; the app writes them.
- Images: `posterUrl(image, size)`, `backdropUrl`, `stillUrl`, `profileUrl` and `logoUrl` give
  `image.tmdb.org` URLs for a TMDB path, or a picture's own URL. `recordPoster(did, value)` and
  `posterBlobUrl(did, blob)` read a record's picture.
- `mediaKey`, `slugify`, `mediaCanonicalPath`, `parseTmdbId`, `parseMediaRouteKind`,
  `toMediaRouteKind` and `yearOf` are atmo.watch's title paths and keys.
- `loadWatchReview({ actor, rkey }, { fetch })` reads a review from its author's PDS, with
  their name and picture from the AppView. It resolves to null for a missing review, one that is
  not about a film or show, one without a title, and an author with a moderation label.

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
  friends' average) show ratings.
- `PosterCard` is a poster that leads to its title, with optional stars over it; `PosterGrid`
  lays them out. `PosterPlaceholder` stands in for a missing poster.
- `ReviewCard`: text marked as spoilers stays covered until it is clicked (`onopen` opens the
  full review instead). Without `likes` it shows only how many likes there are. The heart shows
  at once and goes back when a call rejects; a signed-out viewer (no `viewerDid`) gets
  `onsignin`.
- `ListCard` shows a list as a strip of its first posters.
- `actions` on `PosterCard` and `PosterGrid`, and `posterActions` on `ReviewCard`, wrap the
  poster in the app's own controls: render the snippet they pass.

## Review links

```ts
import { defaultLinkEmbeds, setLinkEmbeds } from '@atmo-dev/kit';
import { reviewLinkEmbed } from '@atmo-dev/kit/watch';

setLinkEmbeds({ embeds: [reviewLinkEmbed(), ...defaultLinkEmbeds] });
```

`reviewLinkEmbed()` shows links to a review on atmo.watch or Popfeed, and a line that is a
review's at-URI, as a card: poster, title, year, stars, the start of the text with spoilers
covered, and the author. It leads to the review on atmo.watch (`href` changes that). It reads
the review with `loadWatchReview` in the viewer's browser, so the author's PDS sees the request;
pass `load` to read it from the app's own server or index instead. The record holds the title,
poster and rating, so nothing is asked of TMDB. While loading, and when there is nothing to
show, the link stays a link.
