---
'@atmo-dev/kit': minor
---

Add `Menu`, `MenuItem` and `MenuSeparator`: actions or links behind a button, with an optional icon, a destructive look, disabled items and separators. `AccountMenu` and the menu of `GroupJoinButton` now use them.

Add `EmojiPicker`, the picker of the post composer and Streamplace chat, for picking one emoji (a reaction) in a `Popover`. It is still fetched when first shown. Its category row now uses Sketchy Icons and sits at the bottom, the skin tone list has its own surface instead of showing the emoji behind it, the search field looks like Kit's inputs, arrow keys move up and down the grid, and the loading state has the size of the loaded picker. On narrow screens the reaction picker in Streamplace chat opens above or below the message instead of off screen.
