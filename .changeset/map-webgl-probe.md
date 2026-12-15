---
'@atmo-dev/kit': patch
---

Event pages check for WebGL2 before mounting the location map, so a browser without it no longer puts the page into SvelteKit's error state.
