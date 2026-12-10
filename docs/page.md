# Page format

`@atmo-dev/kit/page`: the `page.atmo` website format. Lexicons, their generated types, validation,
the checks a record must pass before it is written, node builders and routing. Pure: runs in
Node, Workers and the browser.

```ts
import { recordIssues, isValidRecordKey, route, validateRecord } from '@atmo-dev/kit/page';

validateRecord(record); // [] when the lexicon and the format's own rules hold
recordIssues('page.atmo.page', record, did); // + budget, safe links, same repository
isValidRecordKey('page.atmo.page', rkey); // site: `self`; page: a TID
route(pages, site.home, '/blog/3kxyz'); // { page, params: { rkey: '3kxyz' } }
```

| Export                                                                                  | What                                                                                   |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `lexicons`                                                                              | Generated types and validators per lexicon (`lexicons.PageAtmoDefs.nodeSchema`, …)     |
| `Site`, `Page`, `PageNode`, `NodeStyle`, `Theme`, …                                     | Record types (`SiteRecord` = `Site`, `PageRecordValue` = `Page`)                       |
| `SITE`, `PAGE`                                                                          | The two collection NSIDs                                                               |
| `validateRecord`, `isValidPath`                                                         | Lexicon validation plus unique ids, leaf/container shape, path grammar, public AT URIs |
| `PAGE_BUDGET`, `withinBudget`, `recordBytes`, `countNodes`                              | 500 kB and 1,000 nodes per page                                                        |
| `recordIssues`, `pageIssues`, `siteIssues`                                              | Everything a write must pass; `forbiddenRecords` for URIs the host never writes        |
| `isValidRecordKey`                                                                      | The record-key rule                                                                    |
| `isSafeUri`, `isSafeSvg`                                                                | Link schemes; SVG bytes that may become an `image/svg+xml` blob                        |
| `listNode`, `query`, `repoRecords`, `viewNode`, `latestRecord`, `fallback`, `freeId`, … | Node builders                                                                          |
| `toUri`, `webUrl`, `appLinkUri`, `imageSource`                                          | Turn entered values into storable URIs, or undefined                                   |
| `route`, `normalizePath`, `usablePages`, `pageHref`, `itemHref`, `listOf`, `sitePaths`  | Paths to pages and pages to links                                                      |
| `toColor`, `palette`                                                                    | A palette name or `#rrggbb` as a stored `page.atmo.theme#color`                        |

The lexicon JSON is at `@atmo-dev/kit/lexicons/page.atmo.<name>.json`, four fixture sites (Bento,
Linktree, Sections, Multipage) at `@atmo-dev/kit/page/fixtures/<name>/bundle.json`. After editing a
lexicon, run `pnpm page:lexicons`.

Blento's migration of `app.blento.*` records stays in Blento.

## The format

Two record types. A site (`page.atmo.site`, primary at the key `self`) holds identity, theme and
navigation and points at its home page. A page (`page.atmo.page`) holds its whole tree inline:

```
page.sections[]            ordered top-level nodes ("sections")
  node { id, kind, content?, layout?, placement?, presentation?, style?,
         label?, fallback?, inputs?, generatedChildren?, children? }
```

| Section kind | Stored as                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------ |
| grid         | container with `page.atmo.layout#grid`; children carry `page.atmo.placement#gridCell`      |
| links        | container with `page.atmo.layout#flow` and link children                                   |
| list         | container with one `inputs` source and `generatedChildren`                                 |
| profile      | leaf with `page.atmo.content#profile`; `side` or `top` on `page.atmo.presentation#profile` |
| text         | leaf with `page.atmo.content#text`                                                         |

Showing a page takes two reads: `site/self`, then the page (or one listing of the site's pages when
there is navigation or a path to resolve).

### NSIDs

Every NSID has exactly three segments, `page.atmo.<name>`, so the whole format has one authority
(`atmo.page`) and needs one `_lexicon.atmo.page` DNS record. Fragments (`#…`) carry the rest.

| Lexicon                                                  | Definitions                                                                                           |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `page.atmo.site`, `page`                                 | the two records                                                                                       |
| `page.atmo.defs`                                         | node, style, fallback, image, inputs, generated children                                              |
| `page.atmo.content`                                      | core content: `#text #link #image #embed #location #recordRef #profile #tile #view`                   |
| `page.atmo.card`                                         | atmo.page cards (optional; a renderer may show the fallback): `#clock #countdown #video #collections` |
| `page.atmo.layout`, `placement`, `presentation`, `theme` | arrangement and look                                                                                  |
| `page.atmo.source`                                       | `#repoRecords #query` and targets; context values `#ownerDid #routeRecord #latestRecord`              |
| `page.atmo.binding`                                      | list item bindings: `#records #documents #items`, each with an optional `view` hint                   |

### Data from other services

- **Atmosphere data** is read with `#repoRecords` (records of a collection) or `#query` (public XRPC,
  for example the Bluesky AppView). A list is a container whose `generatedChildren` binds one input:
  `#records` for repository records, `#items` for an array in a query's output (`path`, for example
  `feed` or `thread.replies`). `view` is a rendering hint for the items (`post`, `profile`, `cover`,
  `compact`, `upcoming`, …), not a type: unknown hints use the renderer's default.
- **One record** is `#recordRef`: a stored URI, the route's record on an item page (`#routeRecord`),
  or the newest record of a collection (`#latestRecord`, for statuses and livestreams).
- **One object from a query** (a GitHub profile, the track playing now) is `content#view` naming an
  input; the renderer picks its rendering by the query's method.
- **Non-Atmosphere APIs** are `#query` sources against the `tools.atmo.api.*` XRPC wrappers
  (`getGithubProfile`, `getGithubContributors`, `getListenbrainzNowPlaying`,
  `getListenbrainzRecentListens`, `getRssFeed`). Host: `https://api.atmo.tools`.
- **Item pages**: `#documents` and `#records` take an explicit `itemPage` (a page whose path has a
  parameter); items link there, else to the record's own URL.

### What a reader does with something it does not know

| Unknown                                  | Reader                                                       |
| ---------------------------------------- | ------------------------------------------------------------ |
| content type                             | shows `fallback` as a link or text card, else omits the node |
| layout                                   | vertical flow in array order                                 |
| placement                                | ignores it; the parent places the node in array order        |
| presentation                             | ignores it; the content renders plainly                      |
| string value (scheme, radius, surface …) | the default documented on the field                          |
| theme `preset`                           | uses the stored values                                       |
| source or binding type                   | the input is unavailable; static content still renders       |
| node `kind`                              | container if it has children, else leaf                      |

Editors keep everything they do not understand.

### Safe link schemes

Renderers navigate only to `https:`, `http:`, `mailto:`, `tel:` and `data:text/vcard` (a contact
card), plus `page.atmo.page` AT URIs where a field allows them. This holds for every link-like URI:
`content#link.uri`, `content#embed.uri`, `fallback.uri` and `navItem.uri`. Anything else is shown
as text, never as a link, a frame or an image source. Frames are built only from a renderer's own
provider allowlist, sandboxed and without a referrer.
