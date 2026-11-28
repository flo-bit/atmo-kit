---
'@atmo-dev/kit': minor
---

`EventEditor`: an adapter can now say why a save failed. Throw the new `EventSaveError` (from `@atmo-dev/kit/events-data`) from `putRecord` or `uploadBlob`, and the editor shows its message beside the save button in place of "Failed to create event. Please try again." Any other error still shows that generic line.
