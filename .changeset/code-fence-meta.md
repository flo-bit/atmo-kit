---
'@atmo-dev/kit': minor
---

A code fence's whole info string is kept. In ` ```js title="a.js" {1,3} `, `js` is the code block's `lang` and the rest its new `meta`, written back as it was. The editor's language menu keeps `meta` when the language changes, and reading shows only the language. Such a fence no longer falls back with `codeMeta`. That reason is still in `MarkdownFallbackReason` but is no longer reported. Code that rebuilds a fence from `lang` alone should add `meta`.
