---
'@atmo-dev/kit': minor
---

Developer notes open as rich text. Inline code and math keep the link and formatting around them in the editor (`**`x`**`, `[`x`](…)`). Relative links (`/docs`, `other.md`, `#heading`) are kept in the document and the Markdown instead of being dropped; they are shown as text unless the app resolves them with `linkTargets.relative`, whose result must pass `safeLinkHref`. `parseMarkdown` returns `complete: false` and a list of `fallbacks` when it gave up on part of a text, and `RichTextEditor` / `ArticleEditor` take `onincomplete` to refuse editing such a text. `documentToEditor` and `editorToDocument` are exported from `@atmo-dev/kit/richtext`. Copied selections are written as Markdown, and nested emphasis such as `***Wow, nice!***` is no longer over-escaped.
