---
'@atmo-dev/kit': minor
---

Article editor: code blocks are highlighted while written (lowlight, loaded with the first code block and per language), with a language menu and a copy button; `highlightCode` and `codeLanguages` configure it. With the new `deferUpdates`, a long text is written to `value` once typing pauses (off by default), and `flush()` writes it at once.

Link targets: `linkTargets` on the parser, `parseArticleText`, `RichText`, `RichTextEditor`, `ArticleView` and `ArticleEditor` keeps links that are not HTTP(S), such as at-URIs of an app's records, and leads them to the app's own `href` or `component`. Link embeds can take such a target alone on its line with `matchTarget`.
