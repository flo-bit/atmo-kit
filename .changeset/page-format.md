---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page`: the page.atmo format (from Blento's `@blento/atmo-page`). The lexicons (`@atmo-dev/kit/lexicons/page.atmo.*.json`, with `list` added to `page.preset`) and their generated types, which replace the stand-in record types; `validateRecord`, `withinBudget`, `isValidPath`; the record checks `recordIssues`, `isValidRecordKey`, `isSafeUri`, `isSafeSvg`; node builders and `freeId`; routing (`route`, `pageHref`, `itemHref`, …); `toColor`; and four fixture sites at `@atmo-dev/kit/page/fixtures/<name>/bundle.json`. Stored AT URIs must be public (`at://`); `at:space/…` URIs are refused.
