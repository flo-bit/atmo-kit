---
'@atmo-dev/kit': minor
---

Link embeds: a line that is nothing but an at-URI can be shown as an embed. An embed opts in with `matchAtUri({ uri, authority, collection, rkey })`; without one such lines stay text, as before. `RichText`, `loadLinkEmbedData` and `RichTextEditor` (loading, typing, pasting, saving) all take them; `isBareAtUri` and `atUriParts` from `@atmo-dev/kit/richtext` test for one. `LinkEmbed` now shows any `url` that is not a web address as text instead of rendering nothing. `paragraphParts` and `plainTextParts` take an `{ atUri: true }` option for this; without it, and for `RichText`'s custom `embedLink`, predicates still see URLs only. A new `requests: 'app'` marks an embed whose card comes from the app: it is loaded ahead and never put behind a load button. Mini-apps: `tileLinkEmbed` from `@atmo-dev/kit/tiles` shows a line that is only a tile's at-URI as a `TilePlayer`, and `loadTileCard` from `@atmo-dev/kit/tiles-data` reads a card from the tile's own record.
