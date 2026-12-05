---
'@atmo-dev/kit': patch
---

The video player keeps the chosen playback speed when the stream is attached after it was chosen (hls.js loads after the player), instead of falling back to 1×.
