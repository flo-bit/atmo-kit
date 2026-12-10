---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page-editor/core` gets drafts and conflicts: unsaved edits are kept per page in `host.drafts`, keyed by the site and the base CID, as the commands that made them. The editor gains `restoreDrafts`, `reload` (keep the edits as drafts, read the site again, apply drafts still on their base, return stale ones), `reapply` (replay a stale draft onto the new version, listing commands whose target is gone) and `overwrite` (save over the other version with the CIDs read now).
