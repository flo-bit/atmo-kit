---
'@atmo-dev/kit': minor
---

`EventEditor` can keep unsaved changes in the browser. Pass `draftKey` to turn it on; without it nothing is stored. A draft is kept per key with the visibility it was written under, restored onto the loaded values, offered with Restore and Discard when the visibility differs, and removed after a save, a delete, a discard or an undo. With drafts on, the form takes no edits while a save runs or while the page confirms a restored draft's visibility. The browser asks before leaving a page with changes no draft holds.

The editor no longer shows the hashtag hint and its topic link below the description, which left the page without asking.
