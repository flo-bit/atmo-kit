---
'@atmo-dev/kit': patch
---

A channel socket that drops no longer turns a live stream "offline". `Channel.live` came only from segment messages on the socket, so 15 seconds without the socket (stream.place refuses sockets with 429 above about ten per address) took a healthy video down. `live` now keeps its last value while the socket is not connected, and the channel asks the node for the latest segment every five seconds instead, so a stream that really ends or starts in that time is still noticed. `StreamPlayer` also keeps playing while its engine receives media, whatever `live` says, and stops within about ten seconds once the media stops. Engines gain an optional `lastMediaAt()`.
