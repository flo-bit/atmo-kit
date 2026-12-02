---
'@atmo-dev/kit': minor
---

Link embeds: a line that is nothing but an at-URI can be shown as an embed. An embed opts in with `matchAtUri({ uri, authority, collection, rkey })`; without one such lines stay text, as before. `RichText`, `loadLinkEmbedData` and `RichTextEditor` (loading, typing, pasting, saving) all take them; `isBareAtUri` and `atUriParts` from `@atmo-dev/kit/richtext` test for one. `LinkEmbed` now shows an address it cannot link to as text instead of nothing. Mini-apps: `tileLinkEmbed` from `@atmo-dev/kit/tiles` shows a line that is only a tile's at-URI as a `TilePlayer`, and `loadTileCard` from `@atmo-dev/kit/tiles-data` reads a card from the tile's own record.
