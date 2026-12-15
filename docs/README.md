# Guides

Start with the [component overview](components.md). The local `/components`
gallery shows every public component and links to individual interactive examples.

| Guide                                          | Contents                                                  |
| ---------------------------------------------- | --------------------------------------------------------- |
| [Colors and dark mode](colors.md)              | Base/accent ramps, document mode, migration               |
| [Navigation](navigation.md)                    | Icon rails, primary actions, sidebar account menus        |
| [Menus and emoji](menus.md)                    | Action menus, emoji picker in a popover                   |
| [Login](login.md)                              | Handles, DIDs, normalization, callback ownership          |
| [Profiles](profiles.md)                        | Read-only profiles, links, app-owned actions              |
| [Viewer interactions](interactions.md)         | Subscriptions, recommendations, likes, comments and stars |
| [Posts and rich text](social.md)               | Comments, Markdown, facets, embeds, custom providers      |
| [Preferred social client](preferred-client.md) | Client selection, public record, permissions              |
| [Photos and linked media](media.md)            | Photo grids, lightbox, Grain and Streamplace adapters     |
| [Events](events.md)                            | Event UI, editor adapters, optional peers, host defaults  |
| [Articles](articles.md)                        | Publications, Markdown articles, editor, link embed       |
| [Groups](groups.md)                            | Group pages and lists, join states, members, content tabs |
| [plyr.fm](plyr.md)                             | Music cards, public reads and playback policy             |
| [Streamplace](streamplace.md)                  | Live streams, videos, the channel store and chat writes   |
| [Tangled](tangled.md)                          | Repositories, issues, commits, code and activity          |
| [Atmosphere logos](logos.md)                   | Color and monochrome app logos, artwork sources           |
| [Mini-apps](tiles.md)                          | DASL web tiles: card, sandboxed player, full screen       |
| [Films and shows](watch.md)                    | atmo.watch reviews, ratings, posters, lists, review links |
| [AT Tags](at-tags.md)                          | Record metadata and page ownership                        |
| [Link previews](og.md)                         | Static HTML, Bluesky previews and status unfurls          |
| [Safe URLs](urls.md)                           | Link validation and security boundaries                   |
| [Notifications](notifications.md)              | Notification list, per-category settings, push toggle     |
| [Legal pages](legal.md)                        | Documents, footer links, draft authoring and review       |
| [Page format](page.md)                         | page.atmo records: validation, checks, builders, routing  |
| [Page themes](page-theme.md)                   | page.atmo themes: presets, ramps, fonts, CSS variables    |
| [Page sources](page-sources.md)                | page.atmo data sources: resolve, cache, deps, `fetchJson` |
| [Page editor core](page-editor.md)             | page.atmo editor: save pipeline, host gates               |
| [Server preview images](og-render.md)          | JPEG templates, cache and generation limits               |
| [Data label](data-label.md)                    | What an app saves, where, and who can see it              |
| [Reporting](reporting.md)                      | Report form, submission callback, email fallback          |
| [Development](development.md)                  | Local examples, checks, package boundaries                |

## Entry points

| Import                           | Contents                                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `@atmo-dev/kit`                  | General Svelte components and shared helpers                                                                |
| `@atmo-dev/kit/events`           | Event components and event-data exports; not in the main entry                                              |
| `@atmo-dev/kit/events-data`      | Event types, adapter contracts, dates, URLs, and configuration; no UI imports                               |
| `@atmo-dev/kit/events/card`      | `EventCard` and event link embeds alone; needs no optional peers                                            |
| `@atmo-dev/kit/events/editor`    | Record construction, including browser-oriented thumbnail code                                              |
| `@atmo-dev/kit/articles`         | Article components, plus everything in `articles-data`                                                      |
| `@atmo-dev/kit/articles-data`    | Publication and article records, Markdown helpers; no UI imports                                            |
| `@atmo-dev/kit/groups`           | Group components, plus everything in `groups-data`                                                          |
| `@atmo-dev/kit/groups-data`      | Group, member, role, join policy and tab types and helpers; no UI imports                                   |
| `@atmo-dev/kit/at-tags`          | Framework-free record metadata helpers                                                                      |
| `@atmo-dev/kit/og`               | Dependency-free Open Graph and Twitter metadata                                                             |
| `@atmo-dev/kit/urls`             | Dependency-free navigation URL validation                                                                   |
| `@atmo-dev/kit/richtext`         | Framework-free rich-text parsing and plain-text conversion                                                  |
| `@atmo-dev/kit/social`           | Post/profile conversion, preferred-client helpers, embed providers                                          |
| `@atmo-dev/kit/media`            | Provider-neutral photo types                                                                                |
| `@atmo-dev/kit/grain`            | Grain contracts, URL parsing, optional XRPC client                                                          |
| `@atmo-dev/kit/semble`           | Semble contracts, URL parsing, optional API client                                                          |
| `@atmo-dev/kit/plyr`             | Music cards and host player                                                                                 |
| `@atmo-dev/kit/plyr-data`        | Server-safe plyr.fm links and public catalog reads                                                          |
| `@atmo-dev/kit/stickers`         | `Sticker`, material and sticker pickers, `StickerBook`, plus both below; see [Stickers](stickers.md)        |
| `@atmo-dev/kit/stickers-data`    | Bluemoji item parsing, renditions, material recipes and sticker book edits; no UI imports                   |
| `@atmo-dev/kit/stickers-render`  | Framework-free canvas sticker materials, spot regions, tilt and peel                                        |
| `@atmo-dev/kit/streamplace`      | Streamplace data, live `Channel` store, player, chat and cards; see [Streamplace](streamplace.md)           |
| `@atmo-dev/kit/streamplace-data` | Streamplace types, API reads and chat helpers; no UI imports                                                |
| `@atmo-dev/kit/tangled`          | Tangled link embeds, cards, repository list, activity; see [Tangled](tangled.md)                            |
| `@atmo-dev/kit/tangled-data`     | Tangled types, link parsing, reads, the star record; no UI imports                                          |
| `@atmo-dev/kit/logos`            | `AtmosphereLogo` and all logo data exports                                                                  |
| `@atmo-dev/kit/logos-data`       | Named logo data and types; no UI imports                                                                    |
| `@atmo-dev/kit/tiles`            | `TilePlayer` for DASL web tiles; loads `@dasl/tile-loader` on first play; see [Mini-apps](tiles.md)         |
| `@atmo-dev/kit/tiles-data`       | Tile pointers, sizing rules, run cap, browser support; no UI imports                                        |
| `@atmo-dev/kit/watch`            | Stars, posters, review and list cards, review embed, plus `watch-data`; see [Films and shows](watch.md)     |
| `@atmo-dev/kit/og-render`        | Server-only preview images with optional Takumi peer; see [Server preview images](og-render.md)             |
| `@atmo-dev/kit/watch-data`       | Popfeed review and list records, view types, ratings, list kinds, image URLs, links; no UI imports          |
| `@atmo-dev/kit/legal`            | Framework-free legal document and data-label types, drafts, diagnostics                                     |
| `@atmo-dev/kit/page-theme`       | page.atmo themes, font stylesheets in `page-theme/fonts/`; see [Page themes](page-theme.md)                 |
| `@atmo-dev/kit/page`             | page.atmo format: lexicons, types, validation, record checks, builders, routing; see [Page format](page.md) |
| `@atmo-dev/kit/page-sources`     | page.atmo sources: resolve inputs and lists, cache, deps, `fetchJson`; see [Page sources](page-sources.md)  |
| `@atmo-dev/kit/page-cards/match` | page.atmo card matching for renderers: `matchCard`, `readCard`; no writes or drawing code                   |
| `@atmo-dev/kit/page-editor/core` | Headless page editor: save pipeline, host gates, pure card halves; see [Page editor core](page-editor.md)   |
| `@atmo-dev/kit/page.css`         | Tailwind sources for page code; import after `theme.css` in apps that show pages                            |
| `@atmo-dev/kit/theme.css`        | Theme, fonts, Tailwind sources (without page code)                                                          |

The preferred-client schema is published at
`@atmo-dev/kit/lexicons/social.atmo.actor.preferredClient.json`.

Kit owns presentation and interaction. Apps own sessions, permissions, repository
IO, data loading, moderation, caching, routes, and deployment. The login components
do not implement OAuth, and event components are not an AppView.
