---
'@atmo-dev/kit': minor
---

New `@atmo-dev/kit/watch` and `@atmo-dev/kit/watch-data` for atmo.watch's films and shows. `watch-data` (no Svelte, safe on the server) has Popfeed's review, list and list item records, the view types (`MediaSummary`, `ReviewCardModel`, `MediaListModel`), ratings, list kinds and favourites, TMDB and record image URLs, atmo.watch and Popfeed link parsing with link builders, `reviewFromRecord`, `loadAtmoWatchReview`, which reads a review from atmo.watch's public index, and `loadWatchReview`, which reads it from its author's PDS, for apps' servers. `watch` adds `Rating`, `RatingInput`, `RatingSummary`, `PosterPlaceholder`, `PosterCard`, `PosterGrid`, `ReviewCard`, `ListCard` and `watchReviewLinkEmbed`, which shows links to a review as a card.
