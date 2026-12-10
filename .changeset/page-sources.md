---
'@atmo-dev/kit': minor
---

Add `@atmo-dev/kit/page-sources`: Blento's page.atmo source resolver (`resolveSource`, `resolveNode`, caches, deps, freshness) with its recorded tests, plus `fetchJson` for plain JSON XRPC calls, `sourceReader` for card types, and `replayFetch`/`withoutGlobalFetch` for per-type deps tests. Sources now fail closed: without `allowedOrigins`, `#endpoint`, `#didService` and `fetchJson` call nothing. `DEFAULT_ALLOWED_ORIGINS` is the standard set. The `page` stand-in types for sources are now `page-sources`' own.
