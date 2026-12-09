---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page-theme`: page.atmo themes (from Blento's `@blento/atmo-theme`). `resolveTheme`, `themeToCss`, `themeAttributes`, `nodeColorVars`, presets, ramps, contrast and the theme fonts, with one stylesheet per font at `@atmo-dev/kit/page-theme/fonts/<id>.css` (plus `all.css`). The kit now depends on four font packages, pinned exactly so page text keeps its metrics: `@fontsource-variable/geist` 5.2.8, `geist-mono` 5.2.7, `nunito` 5.3.1, `source-serif-4` 5.3.2. `theme.css` no longer scans page code; apps that show pages add `@import '@atmo-dev/kit/page.css'` after it.
