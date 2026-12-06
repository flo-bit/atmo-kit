---
'@atmo-dev/kit': minor
---

Inline palette scripts (`PaletteApply`, event `ThemeApply`) now have a constant body, with the palette in data attributes, so a Content Security Policy can allow them by hash. New `@atmo-dev/kit/csp` entry exports `kitInlineScriptHashes` (and `kitInlineScripts`); also exported from `@atmo-dev/kit`.
