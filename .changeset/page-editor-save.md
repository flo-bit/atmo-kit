---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page-editor/core` gets the page.atmo save pipeline, moved from Blento (`saveSite`, the save tasks, `markStored`/`hasUnsent`, `prepareCopy`, `blobCid`, `FakeRepo`) with Blento's write tests, and `saveDocument(host, doc)`, which runs it behind the host's gates: `canWrite`, the viewer owns the document, no site over legacy records without `host.legacy`, `repo` on every write, `swapRecord` on every delete, and `host.forbiddenRecords`. Also `parseSafeUrl` and `readLimited` for host endpoints, and `PageSaveError`.
