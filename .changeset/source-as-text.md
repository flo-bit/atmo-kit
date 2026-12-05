---
'@atmo-dev/kit': minor
---

HTML and front matter kept with `keepHtml` and `keepFrontMatter` are edited in the editor as their source text instead of as boxes edited in a dialog. An HTML block and front matter are text blocks like a code block. HTML inside a line is text marked like inline code: typing inside a tag edits it, typing beside it does not. Typing, Enter, paste and Backspace work on the source as in code, so nothing replaces a selected box any more. Front matter is still read only at the start, and a text opens with the cursor after it. The new `focusText()` on `RichTextEditor` puts the cursor there. Reading never inserts HTML as HTML, as before.
