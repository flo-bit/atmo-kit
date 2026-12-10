---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page-editor/core` gets pages, navigation and sections, moved from Blento's editor (`pages.ts`, `stack.ts`, `links.ts`, `lists.ts`, `text.ts`, `look.ts`): `startSite` (Posts stores `preset: 'list'`), `addPage`, `deletePage`, home, menu, post pages, section, link and list edits, and the site's look. They run on a draft and become commands through `editCalls`, so they undo like every other edit. Also `blankDocument` and `capabilities(doc)` for progressive disclosure. Sections have no headings: `setStyle` refuses a label on a top-level node. `Commands.setPage` also takes `preset`.
