---
'@atmo-dev/kit': minor
---

Mini-apps: `TilePlayer` plays DASL web tiles (`ing.dasl.masl`) from a new `@atmo-dev/kit/tiles` entry, with `@atmo-dev/kit/tiles-data` for pointer parsing, sizing and the run cap without UI. A tile starts only on a click, runs in a sandboxed frame inside a labelled boundary, in place or over the page, and stops when it leaves the view. The player's bar stays on screen while any of the tile is, a tile cannot scroll the page or leave entries in the history, and `@dasl/tile-loader` is pinned to an exact version.
