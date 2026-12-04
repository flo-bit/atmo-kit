---
'@atmo-dev/kit': minor
---

Developer notes open as rich text. Inline code and math keep the link and formatting around them in the editor (`**`x`**`, `[`x`](…)`). Relative links (`/docs`, `other.md`, `#heading`) are kept in the document and the Markdown instead of being dropped; they are shown as text unless the app resolves them with `linkTargets.relative`, whose result must pass `safeLinkHref`. `parseMarkdown` returns `complete: false` and a list of `fallbacks` when it gave up on part of a text, and `RichTextEditor` / `ArticleEditor` take `onincomplete` to refuse editing such a text. `documentToEditor` and `editorToDocument` are exported from `@atmo-dev/kit/richtext`. Copied selections are written as Markdown, and nested emphasis such as `***Wow, nice!***` is no longer over-escaped.

Two changes apps without these options see: copying from a Markdown editor now puts Markdown on the clipboard as plain text (pasting prose into a plain-text field elsewhere shows its escapes, such as `1\. Not a list`), and a relative link in the editor is saved instead of being dropped to its label; it is shown in the editor with a dotted underline and no address, and as text when reading.
