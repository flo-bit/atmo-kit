---
'@atmo-dev/kit': minor
---

`EventEditor` can import an event into a new event's open form: `getImportState()` says whether an import would replace work, and `importEvent(prefill, allowReplace)` replaces the whole form, keeping the visibility. With a `draftKey`, the import is stored at once as the draft.
