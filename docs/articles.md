# Articles

Long-form writing as [standard.site](https://standard.site) records: a
`site.standard.publication` is a blog, a `site.standard.document` is a post in it, and the
post's content is Markdown (`blog.atmo.content.markdown`: the `text`, and the uploaded
`images` it refers to as `![alt](cid:{cid})`).

The Markdown is CommonMark with strikethrough, tables, footnotes, task lists and math, plus two
extensions other readers show as plain text: `==highlighted==` text, and GitHub's callouts, a
quote whose first line is `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]`.

```ts
import { ArticleView, ArticleEditor, ArticleCard, articleLinkEmbed } from '@atmo-dev/kit/articles';
import { parseArticle, articleRecord, parseArticleText } from '@atmo-dev/kit/articles-data';
```

`@atmo-dev/kit/articles-data` has the records and pure helpers, without Svelte or a DOM, for
servers. `@atmo-dev/kit/articles` adds the components and re-exports the data.

Kit reads and builds records. The app loads them, uploads blobs, writes records, keeps drafts
and owns the routes.

> The Markdown content lexicon is not published yet, so its name and shape can still change.

## Records

| Function                                          | Does                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------- |
| `parsePublication(did, rkey, value, origin?)`     | A publication registered under its own address on `origin`           |
| `parseAnyPublication(did, rkey, value, origin?)`  | That, or a publication with a site of its own (`url` set)            |
| `parseArticle(did, rkey, value)`                  | A document with Markdown content in one of the author's publications |
| `parseExternalDocument(rkey, value, publication)` | A document of a publication made elsewhere, linking to that site     |
| `documentPublication(did, value)`                 | rkey of the publication a document names                             |
| `publicationRecord({ … })`                        | The publication record to write                                      |
| `articleRecord({ … })`                            | The document record to write                                         |

Parsers return `null` for anything they do not recognise, and never throw. `origin` defaults
to `https://atmo.blog`: a publication is "made here" when its `url` is
`{origin}/profile/{did}/publication/{rkey}`, and its documents have the path `/article/{rkey}`.
`publicationUrl`, `articleUrl`, `publicationPath`, `articlePath`, `publicationUri` and
`documentUri` build those addresses, `parseArticleLink(url, origins?)` reads one.

A publication can choose its colors: `publicationRecord({ …, theme: { accent, base } })` takes two
of the kit's palettes (`accentColors`, `baseColors`), `parsePublication` returns them as `theme`.
They are stored as `preferences.accentColor` and `preferences.baseColor`, and as standard.site's
`basicTheme` (`basicTheme(palette)`: the same colors as RGB) for sites that do not know the
palettes. `PalettePicker` chooses them and `PaletteApply` gives a page to them:

```svelte
<PalettePicker bind:accent bind:base />
<PaletteApply accent={publication.theme?.accent} base={publication.theme?.base} />
```

The builders validate and throw an `ArticleError` whose message can be shown. Both keep the
fields of `existing` they do not know, so editing does not drop what other apps wrote:

```ts
const record = articleRecord({
	did,
	rkey, // a new TID, or the post being edited
	publication, // rkey of one of the author's publications
	title,
	description, // optional; otherwise the opening of the text
	cover, // a newly uploaded blob, null to remove, undefined to keep
	text, // article Markdown; uploaded images are cid: destinations
	blobs, // images uploaded for this version
	existing // the record being edited
});
await client.post('com.atproto.repo.putRecord', {
	input: { repo: did, collection: DOCUMENT_COLLECTION, rkey, record }
});
```

A document stays within `ARTICLE_LIMITS.recordBytes` (140 KB as JSON), which is what account
servers accept in one write: `textContent`, the plain copy of the text, is cut short when there
is no room for all of it, and a text too long by itself is refused.

Every `cid:` image in the text must be in `blobs` or already in `existing`; the record lists
them so that the blobs stay alive. `ARTICLE_LIMITS` and `ARTICLE_IMAGE_TYPES` (PNG, JPEG, WebP
and AVIF; no GIFs for now, which image CDNs serve as a still) are the limits the builders
enforce; `prepareArticleImage(file, maxBytes?)` re-encodes an image in the browser, only when
needed, to fit them.

## Reading

Parse on the server and pass the document on, as with any `RichText`:

```svelte
<script lang="ts">
	import { ArticleView } from '@atmo-dev/kit/articles';
	let { data } = $props();
</script>

<ArticleView
	article={data.article}
	content={data.content}
	cover={coverUrl}
	author={{ name, avatar, href }}
	imageSrc={(url) => blobUrl(imageCid(url))}
	code={data.code}
	math={data.math}
/>
```

- `content`: `parseArticleText(article.text)`. Pass `null` as the second argument for the
  default `cid:` images, and `linkTargets` third to keep links to the app's records.
- `imageSrc`: where a `cid:` image loads from. Return `undefined` for images the record does
  not hold.
- `cover`, and what `imageSrc` returns, may be a `SizedImage` instead of an address:
  `{ src, srcset?, sizes?, width?, height?, loading?, fetchpriority? }`. With `width` and
  `height` the image's space is kept while it loads, and a tall image is narrowed to stay
  within the window without stretching. `srcset` takes width descriptors (`1000w`); unsafe or
  malformed candidates are dropped. Text images load lazily unless `fetchpriority` is `high`.
- `code`, `math`: optional markup rendered by the app, by `articleCodeKey(value, lang)` and
  `articleMathKey(value, display)`. It is inserted as is, so only pass the output of a
  highlighter or formula renderer, which escape their input. highlight.js class names are
  styled with GitHub's light and dark themes. Without an entry, code is shown plain (still
  with its copy button) and a formula as its source.
- `header`, `actions`: snippets above the title and at the end of the byline.
- `byline`: a snippet in place of the author, e.g. the publication.
- `html`: renders HTML kept with `keepHtml`; see [HTML, front matter and line
  endings](#html-front-matter-and-line-endings). Without it, HTML is shown as its source.
- `children`: the text when it is not Markdown, shown when there is no `content`. The app renders and
  styles it; `articleClass` gives it the same typography.

`articleClass` is the typography on its own, for a `RichText` with `headingOffset={1}`.
`ArticleCard` is an article in a list; `layout="row"` puts a small cover beside the text.
`autoDescription(document)` is the description an
article gets when its author writes none.

## Writing

```svelte
<ArticleEditor
	bind:title
	bind:description
	bind:text
	bind:cover
	images={{ upload, src }}
	onchange={saveDraftSoon}
	status="Saved in this browser"
	error={problem}
	{searchActors}
>
	{#snippet actions()}<Button size="sm" onclick={publish}>Publish</Button>{/snippet}
</ArticleEditor>
```

`images.upload(file, kind)` stores a pasted, dropped or picked file and returns what to write
as its destination: a URL, or the app's own reference (`local:…` for an image kept with a
draft, to be uploaded on publishing). `kind` is `'cover'` for the cover. `images.src(url)`
returns the address to load such a reference from. Without `images`, no images can be added.

Clicking an image (or Enter while it is selected) opens its alt text and caption. The caption
is the image's Markdown title, `![alt](url "caption")`, and `ArticleView` shows it under the
image.

Writing works as in a notes app. `/` lists what can be added (headings, lists, to-dos, quote,
callout, code, math, divider, image, table, footnote), selected text gets a formatting bar with
a "turn into" list, `Mod-K` edits a link, and touch screens get a toolbar above the keyboard.
Enter and the arrow keys move between title, description and text, and Backspace on an empty
first line leads back to the description.

Pasting a whole Markdown file works: front matter is dropped, and its `title` or a leading
`# Heading` becomes the title when there is none yet (`readPastedArticle`).

The editor publishes nothing. On publishing, upload the images the text refers to, rewrite
their destinations to `cid:{cid}`, and write `articleRecord(…)`.

## Code in the editor

Code blocks are highlighted as they are written, with the highlight.js class names and colours
`ArticleCodeBlock` shows when reading, in light and dark. Each block has a language menu and a
copy button:

- **Auto** (no info string) guesses among a small set of common languages.
- A language writes its name as the fence's info string (` ```typescript `). A name other
  editors give it (`ts`, `shellscript`, …) is recognised and kept as written.
- **Plain text** writes `text` and is not highlighted. **Math** is a displayed formula.
- A name Kit does not know is kept, shown in the menu, and not highlighted.
- The rest of the info string (` ```ts tab="TypeScript" `, ` ```js title="a.js" {1,3} `)
  is kept as written, as the code block's `meta`, and stays when the language changes. Reading
  shows only the language.

The highlighter is [lowlight](https://github.com/wooorm/lowlight) (highlight.js, as atmo.blog
uses on its server). It loads with the first code block an editor shows, and each language with
the first block in it: an editor without code downloads none of it. A change highlights only
the block it touched, and blocks over 50,000 characters stay plain.

```svelte
<ArticleEditor bind:text codeLanguages={[elixir]} />
<!-- or <RichTextEditor markdown="article" highlightCode={false} /> -->
```

`CODE_LANGUAGES` and the `CodeLanguage` type (from `@atmo-dev/kit/articles` or
`@atmo-dev/kit`) are the defaults: highlight.js's common set, with the names other editors give
them (`ts`, `ts-tags`, `shellscript`, …). An app adds others as
`{ name, label, aliases?, auto?, load }`, where `load` returns a highlight.js grammar, e.g.
`() => import('highlight.js/lib/languages/elixir')`. `highlightCode={false}` keeps the menu and
copy button but highlights nothing.

When reading, highlighting is still the app's, through `code` (above), so that it happens on the
server. Highlight with highlight.js and the same aliases so both look the same. A block with no
language is guessed in the editor (Auto); to show it highlighted when reading too, use
`highlightAuto` on the server, or it is shown plain.

## Links to an app's records

`parseArticleText(text, allowImage, linkTargets)`, and `linkTargets` on `ArticleView` and
`ArticleEditor`, keep links whose destination is not a web address, such as at-URIs of the
app's own pages. See [Link targets](social.md#link-targets).

Relative links (`/docs`, `other.md`, `#heading`) are kept in the text and shown as text unless
`linkTargets.relative` says where they lead.

## Developer notes

Text written elsewhere, such as a folder of `.md` files, opens as rich text: inline code keeps
its link and formatting (``**`x`**``, ``[`api`](api.md)``), relative links are kept, and a copied
selection is Markdown. When the parser cannot keep a text as written, `onincomplete` on
`ArticleEditor` hears about it first and can keep the editor from changing it; see
[When the parser gives up](social.md#when-the-parser-gives-up).

```svelte
<ArticleEditor
	bind:text
	linkTargets={{ relative: (url) => notePath(url) }}
	onincomplete={() => {
		showSource = true;
		return false;
	}}
/>
```

### HTML, front matter and line endings

Documentation is often full of HTML (`<Note>`, `<details>`, `<br>`, `<!-- … -->`), starts
with front matter, or has Windows line endings. Kit can keep all three as written. Each one
needs its own option, so apps that do not set them work as before: there, HTML is shown as
text and listed as a fallback.

```svelte
<ArticleEditor bind:text keepHtml keepFrontMatter keepLineEndings />
```

```ts
const content = parseArticleText(text, null, linkTargets, {
	keepHtml: true,
	keepFrontMatter: true,
	keepLineEndings: true
});
```

- `keepHtml`: raw HTML becomes an `html` node, either a block or inside a line. It is written
  back exactly as it was. Where Markdown needs an empty line to end an HTML block, Kit adds
  one; the read-back check covers this. In the editor, HTML is edited as its source text: a block
  like a code block, and HTML inside a line like inline code. Typing inside it edits the HTML;
  typing beside a tag in a line is ordinary text.
- `keepFrontMatter`: `---` … `---` (or `+++` … `+++`) at the very start becomes a
  `frontMatter` block. It is shown and edited like an HTML block, and a text opens with the
  cursor after it (`focusText()` on `RichTextEditor` puts it there too). Front matter pasted anywhere
  but the start becomes a code block. `RichText` and `ArticleView` show it as its source. Parsed
  without `keepFrontMatter`, it is read as Markdown: the `---` as a rule and the keys as a
  heading. To leave it out when reading, keep it and drop the `frontMatter` block, or strip it
  from the text before parsing.
- `keepLineEndings`: a text whose lines all end in `\r\n` is read with `\n`, and
  `richTextToMarkdown` writes `\r\n` again (`document.lineEnding`). A text that mixes line
  endings, or that comes with `facets`, still falls back with `lineEndings`.

Kit never inserts HTML as HTML. By default `RichText` and `ArticleView` show it as its
source text and hide comments. To render it, pass an `html` snippet:

```svelte
<ArticleView {article} {content}>
	{#snippet html(value, { block })}
		<DocsComponent source={value} {block} />
	{/snippet}
</ArticleView>
```

`value` is the HTML exactly as the author wrote it. Kit does not sanitize it. Render it with
your own components, or pass it through a sanitizer (such as DOMPurify) before `{@html}`.
Plain text, descriptions and search text use the HTML's source without comments, and leave
out front matter. `inlineText(node)` from `@atmo-dev/kit/richtext` gives the text of any
inline node the same way, including kinds added later. Use it rather than listing node types.

With `keepFrontMatter`, `ArticleEditor` keeps pasted front matter as written instead of
taking its `title` for the title.

## Link embed

Shows links to article pages as article cards, in `RichText`, `RichTextEditor` and posts:

```ts
import { defaultLinkEmbeds, setLinkEmbeds } from '@atmo-dev/kit';
import { articleLinkEmbed } from '@atmo-dev/kit/articles';

setLinkEmbeds({
	embeds: [
		articleLinkEmbed({
			loadArticle: async (actor, rkey) => ({ did, article, author, publication })
		}),
		...defaultLinkEmbeds
	]
});
```

`loadArticle` returns the author's DID and an `ArticleSummary` (from `parseArticle` and
`articleSummary`), or nothing to leave the link as it is. `origins` defaults to atmo.blog;
`local: true` opens cards as paths in this app; `cover(did, cid)` says where covers load from
(Bluesky's image CDN by default); `skip` leaves some links alone, such as the article being
shown.

## Publication icons

`PublicationIcon` shows a publication's icon, or its initial when it has none. `IconMaker`
(from `@atmo-dev/kit`) is a dialog that makes one: a color and optionally a drawing, handed to
`onmade` as a 512×512 PNG to upload as the publication's `icon`. Its artwork loads when the
dialog first opens.
