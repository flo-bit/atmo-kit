---
'@atmo-dev/kit': patch
---

`EventView` fetches MapLibre only when it shows a map: for an event with coordinates, in a browser with WebGL2. Other event pages no longer download it.
