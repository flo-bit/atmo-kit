---
'@atmo-dev/kit': patch
---

`StreamPlayer` goes back to WebRTC after falling back to HLS. On the `low` delay a player that had fallen back stayed on HLS for the rest of the visit. It now tries WebRTC again in the background once HLS has played for a minute, less often after each try that fails, and when the browser comes back online, and switches only once video arrives. The settings menu keeps the chosen delay ticked and says when it is not working, instead of ticking "Smoother". A live stream whose HLS code could not be fetched (the network was down at the moment of the fallback) now keeps trying instead of ending on "This video could not be played". New export: `probeWebRTC`.
