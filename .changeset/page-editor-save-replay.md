---
'@atmo-dev/kit': patch
---

The editor replays edits made while a save writes onto the saved document, so tasks the save finished (uploads) stay finished and no `blob:` link comes back. Before, the next save could redo an upload into image content or write a `blob:` link, and every later save failed as invalid.
