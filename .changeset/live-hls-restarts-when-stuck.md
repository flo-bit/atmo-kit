---
'@atmo-dev/kit': patch
---

Live HLS playback that gets stuck starts again by itself. After about ten seconds without network, hls.js 1.7 can go on loading video for ever without playing it and without reporting an error, so the player showed a spinner until the page was reloaded. `startHls` now restarts a live stream that has had nothing to play for ten seconds while segments keep arriving, or while the browser is online and nothing arrives at all. It leaves alone a stream that is paused, has not started yet or is offline, and waits longer after each restart that did not help.
