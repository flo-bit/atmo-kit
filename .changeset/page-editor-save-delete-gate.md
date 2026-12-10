---
'@atmo-dev/kit': patch
---

`saveDocument` refuses a save that has a stored page to delete when the host has no `repo.deleteRecord`, before anything is written (it used to write the pages and site first and fail at the delete).
