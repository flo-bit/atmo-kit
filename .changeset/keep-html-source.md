---
'@atmo-dev/kit': minor
---

Pages with raw HTML, front matter or CRLF line endings can open as rich text and be written back unchanged. Each needs an option: `parseMarkdown` (and `parseArticleText`, `RichTextEditor`, `ArticleEditor`) take `keepHtml`, `keepFrontMatter` and `keepLineEndings`. Kept HTML is an `html` node, as a block or inside a line, and is written back exactly as it was. Front matter is a `frontMatter` block at the start. A CRLF text is read with `\n` and written back with `\r\n`; a text that mixes line endings still falls back. In the editor, HTML and front matter show as source boxes (and HTML inside a line as a chip), edited in a small source dialog. `RichText` and `ArticleView` show HTML as its source text and never insert it as HTML; an app can render it with the new `html` snippet, which gets the raw, unsanitized value. Plain text and descriptions use the HTML's source without comments, and leave out front matter. Without the options nothing changes.

`RichTextBlock` and `RichTextInline` gain an `html` member, and `RichTextBlock` a `frontMatter` member. TypeScript code that narrows these types and assumes every other node has `children` must handle them, e.g. `if (node.type === 'html') return node.value;` next to `code`, or `'children' in node`. `inlineText(node)` from `@atmo-dev/kit/richtext` gives the text of any inline node, including kinds added later.

Also: `readPastedArticle` takes `{ keepFrontMatter }`; front matter may start with `#` comment lines and a byte order mark, and a `+++` fence is closed only by `+++`.
