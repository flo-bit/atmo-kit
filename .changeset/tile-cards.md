---
'@atmo-dev/kit': minor
---

Mini-apps in chat, descriptions and comments: `TilePlayer` takes `compact`, a small one-row card (picture, name, author) that opens the tile over the page and stays in place meanwhile; `tileLinkEmbed({ compact: true })` uses it, and `StreamChat` always does. Chat messages show a card for each tile at-URI in their text (at most three), keep its room while it loads and leave it out of the text where it ends it. `tileLinkEmbed`'s `verdict` gets a third argument, `{ by }`, the DID of whoever wrote the link (the chat's sender, or `RichText`'s new `by` prop), and can answer `pending` (nothing of the tile shown yet, and the card not asked for) or `hidden` (the link as written, and no card asked for). A card that fails to load is the link as written. Link embed components get `compact` and `by`, and an embed with a compact form declares `compactHeight`. Show past a content warning now moves the keyboard to the Play button.
