# Components

All public Svelte components, grouped by purpose. Import from `@atmo-dev/kit`
unless noted. Helpers, types, and other entry points are listed in the
[guide index](README.md#entry-points).

Run `pnpm dev` and open `/components` for visual previews of every component.
Select one to open its individual interactive example at `/components/<name>`.
Typed props live alongside each component in
[`src/lib/components`](../src/lib/components) and [`src/lib/events`](../src/lib/events).

## Foundation

Local examples: `/`.

| Component       | Purpose                                            |
| --------------- | -------------------------------------------------- |
| `Button`        | Actions and links, variants, sizes, loading states |
| `IconButton`    | Icon-only actions with accessible labels           |
| `Icon`          | Sketchyicons rendering and sizing                  |
| `Heading`       | Section and page headings                          |
| `Subheading`    | Compact section headings                           |
| `Surface`       | Recessed containers                                |
| `Badge`         | Labels and statuses                                |
| `Avatar`        | Profile images with generated fallbacks            |
| `InsetImage`    | Framed images                                      |
| `Modal`         | Portaled dialogs with focus management             |
| `IconMaker`     | A dialog that makes a square icon                  |
| `PalettePicker` | Choosing an accent and a base color                |
| `PaletteApply`  | Gives the document a chosen palette                |
| `Tabs`          | Keyboard-accessible tabs and panels                |

## Forms and editing

Local examples: `/` for native fields, `/examples` for editors and popovers.
[Menus and emoji](menus.md) covers `Menu` and `EmojiPicker`.

| Component            | Purpose                                         |
| -------------------- | ----------------------------------------------- |
| `Input`              | Native text inputs                              |
| `Textarea`           | Multiline inputs                                |
| `Select`             | Native select fields                            |
| `DatePicker`         | Calendar date selection                         |
| `TimePicker`         | Time selection                                  |
| `DateTimePicker`     | Combined date and time selection                |
| `TimezonePicker`     | Time-zone selection                             |
| `Checkbox`           | Checkbox fields                                 |
| `Label`              | Form-control labels                             |
| `ToggleGroup`        | Single-selection segmented controls             |
| `ToggleGroupItem`    | Toggle-group options                            |
| `Popover`            | Anchored, portaled content                      |
| `Menu`               | Actions or links behind a button                |
| `MenuItem`           | A menu action or link, optional icon            |
| `MenuSeparator`      | A line between groups of menu items             |
| `EmojiPicker`        | Search and pick one emoji                       |
| `InlineEditor`       | In-place text editing                           |
| `RichTextEditor`     | Markdown or plain-text editing with live embeds |
| `PostComposer`       | Threads, media, GIFs, emoji and reply settings  |
| `PostComposerDialog` | The composer in a dialog                        |
| `CharRing`           | Remaining characters as a ring                  |

## Navigation

[Guide](navigation.md) · Local example: `/navigation`.

| Component          | Purpose                                         |
| ------------------ | ----------------------------------------------- |
| `IconRail`         | Desktop icon rail, mobile bar or drawer         |
| `WorkspaceSidebar` | Desktop sidebar, mobile drawer                  |
| `PullToRefresh`    | Pull the page down to refresh, on touch screens |
| `AccountMenu`      | Profile, account switching and sign-out actions |

## Login

[Guide](login.md) · Local examples: `/login`.

| Component           | Purpose                                        |
| ------------------- | ---------------------------------------------- |
| `LoginForm`         | Handle/DID entry and app-owned login callbacks |
| `LoginDialog`       | Login flow in a dialog                         |
| `SignupPermissions` | Permission review for account creation         |
| `ActorSearchField`  | Account search using an app-supplied provider  |
| `RecentAccounts`    | Recent-account selection and removal           |

These are UI components, not an OAuth implementation.

## Profiles

[Guide](profiles.md).

| Component     | Purpose                                                     |
| ------------- | ----------------------------------------------------------- |
| `UserProfile` | Read-only profile header, bio, links, and app-owned actions |

## Posts and rich text

[Guide](social.md) · [Preferred-client integration](preferred-client.md) · Local examples: `/examples`.

| Component            | Purpose                                             |
| -------------------- | --------------------------------------------------- |
| `RichText`           | Plain text, facets, and pre-parsed Markdown         |
| `PostContent`        | Post text, media, quotes, and record cards          |
| `NestedComments`     | Threaded replies with foldable branches             |
| `PostComments`       | The replies to a post, loaded and shown as comments |
| `LinkCard`           | External link previews                              |
| `ExternalEmbed`      | Provider-based media and playback controls          |
| `LinkEmbed`          | A link shown as a post, profile, or player          |
| `SocialClientPicker` | Preferred social-client form fields                 |

## Photos and linked media

[Guide](media.md) · Local examples: `/examples`.

| Component                | Purpose                                                 |
| ------------------------ | ------------------------------------------------------- |
| `PhotoGrid`              | Responsive grid and content-warning gates               |
| `PhotoLightbox`          | Fullscreen, swipeable photo viewer                      |
| `ImageDropper`           | Image drag-and-drop overlay and app-owned file callback |
| `GrainAlbumPicker`       | Album selection using app-supplied callbacks            |
| `GrainAlbumView`         | Album display using an app-supplied provider            |
| `SembleCollectionPicker` | Link-collection selection using app-supplied callbacks  |
| `SembleCollectionView`   | Link-collection display using an app-supplied provider  |
| `StreamplacePicker`      | Stream selection and app-owned identity resolution      |

## Notifications

[Guide](notifications.md).

| Component                | Purpose                                             |
| ------------------------ | --------------------------------------------------- |
| `NotificationList`       | Notifications with unread markers and dates         |
| `NotificationSettings`   | Per-category in-app and channel choices             |
| `NotificationPushToggle` | Push on or off for this device, with blocked states |

## Legal and reporting

[Legal guide](legal.md) · [Reporting guide](reporting.md) · Local legal examples: `/legal`.

| Component       | Purpose                                              |
| --------------- | ---------------------------------------------------- |
| `LegalDocument` | App-owned policy documents                           |
| `LegalFooter`   | Configured policy links and report action            |
| `ReportDialog`  | Report form, submission feedback, and email fallback |

## Data label

[Guide](data-label.md) · Local example: `/data`.

| Component   | Purpose                                      |
| ----------- | -------------------------------------------- |
| `DataLabel` | What an app saves, where, and who can see it |

## Page metadata

[AT Tags guide](at-tags.md).

| Component   | Purpose                                                  |
| ----------- | -------------------------------------------------------- |
| `PageTitle` | Document title with site name and configurable separator |
| `AtTags`    | Record and identity relationships in document metadata   |

## Events

Import from **`@atmo-dev/kit/events`**, not the main entry. See the
[event guide](events.md) for adapters, required optional peers, and current host-route defaults.
Types and non-UI helpers are available separately from `@atmo-dev/kit/events-data`.

| Component             | Purpose                                                 |
| --------------------- | ------------------------------------------------------- |
| `EventCard`           | Compact event previews                                  |
| `EventCoverArt`       | Seeded SVG event covers                                 |
| `EventView`           | Full event presentation                                 |
| `EventEditor`         | Event creation and editing through an app-owned adapter |
| `EventRsvp`           | RSVP controls and attendee status                       |
| `EventAttendees`      | Attendee lists and counts                               |
| `EventComments`       | Event discussion and comment composition                |
| `StarterPackButton`   | Starter-pack actions for attendees                      |
| `ConferenceTimetable` | Conference tracks and talk schedules                    |
| `VodPlayer`           | Recording playback                                      |
| `VodTranscript`       | Transcript with playback navigation                     |

## Articles

Import from **`@atmo-dev/kit/articles`**. See the [article guide](articles.md). Records and
pure helpers are available separately from `@atmo-dev/kit/articles-data`.

| Component          | Purpose                                              |
| ------------------ | ---------------------------------------------------- |
| `ArticleCard`      | An article as a row with its cover                   |
| `ArticleView`      | An article as it is read                             |
| `ArticleEditor`    | The writing surface: cover, title, description, text |
| `ArticleCodeBlock` | Code block with copy button, app-owned highlighting  |
| `PublicationIcon`  | A publication icon, or its initial                   |

## Groups

Import from **`@atmo-dev/kit/groups`**. See the [group guide](groups.md). Types and helpers
without UI are available separately from `@atmo-dev/kit/groups-data`.

| Component            | Purpose                                                    |
| -------------------- | ---------------------------------------------------------- |
| `GroupAvatar`        | A group picture on a rounded square, or a group icon       |
| `GroupHeader`        | The top of a group page: picture, name, handle, text       |
| `GroupRow`           | A group in a list, with an optional action                 |
| `GroupJoinButton`    | Join, ask to join, accept an invite, withdraw or leave     |
| `GroupTabs`          | The content tabs a group turned on, then About and Members |
| `GroupAbout`         | Join policy, website and rules                             |
| `GroupAboutEditor`   | For admins: name, picture, text, website, who can join     |
| `GroupTabSettings`   | For admins: which content tabs a group has, who reads them |
| `GroupMembers`       | The roster with role badges, waiting requests and invites  |
| `GroupInviteForm`    | Invite someone by handle, with a note                      |
| `GroupPosts`         | Posts in a group, newest first                             |
| `GroupPostActions`   | Reply, like and delete buttons under a post in a group     |
| `GroupEvents`        | Events in a group, as event cards                          |
| `GroupArticles`      | Articles in a group, with their authors                    |
| `GroupGalleries`     | Galleries of photos in a group, each with its first photo  |
| `GroupGalleryEditor` | A gallery: title, description, photos in order, alt text   |

The date/time controls and `ImageDropper` are core components. Existing imports
from `@atmo-dev/kit/events` remain compatibility aliases of the same components.

Event backgrounds, editor sections, maps, and other implementation details are
internal unless exported by the public entry. Files in the source tree are not
necessarily supported imports.

## plyr.fm

Import from **`@atmo-dev/kit/plyr`**. See [playback and consent](plyr.md).

| Component  | Purpose                                       |
| ---------- | --------------------------------------------- |
| `PlyrCard` | Tracks, albums, playlists and artist releases |

## Stickers

Import from **`@atmo-dev/kit/stickers`**. See the [stickers guide](stickers.md).

| Component               | Purpose                                                         |
| ----------------------- | --------------------------------------------------------------- |
| `Sticker`               | Artwork in a material, with optional tilt and peel              |
| `StickerMaterialPicker` | Choose a material from swatches of the artwork                  |
| `BookskySticker`        | A Booksky collectible that catches the light on hover           |
| `StickerPicker`         | Search and select stickers from app-provided sources            |
| `StickerBook`           | A paper book of placed stickers with a pocket and owner editing |
| `StickerPage`           | One 6 by 7 page of stickers at their recorded places            |
| `StickerPocket`         | A paper pocket of loose stickers                                |

## Streamplace

Import from **`@atmo-dev/kit/streamplace`**. See the [Streamplace guide](streamplace.md) for
the data helpers and the channel store.

| Component          | Purpose                                                              |
| ------------------ | -------------------------------------------------------------------- |
| `StreamPlayer`     | Live streams and recordings with quality, delay and theater controls |
| `StreamChat`       | Live chat with replies, reactions, link previews and moderation      |
| `StreamCard`       | A live stream with picture, viewers and a hover preview              |
| `VideoCard`        | A recording with thumbnail, length and views                         |
| `StreamChatPopups` | New chat messages shown briefly while the chat is hidden             |

## Tangled

Import from **`@atmo-dev/kit/tangled`**. See the [Tangled guide](tangled.md) for the link
embeds, reads and stars.

| Component           | Purpose                                                         |
| ------------------- | --------------------------------------------------------------- |
| `TangledRepoCard`   | A repository: owner, description, language, counts, Star button |
| `TangledIssueCard`  | An issue or pull request: title, state, repository, author      |
| `TangledCommitCard` | A commit: first line of the message, repository, hash, author   |
| `TangledCode`       | Highlighted lines of a file or a snippet, with a copy button    |
| `TangledRepoList`   | An account's repositories as cards                              |
| `TangledActivity`   | Activity by month: commits, busiest repositories, issues, pulls |

## Atmosphere logos

Import from **`@atmo-dev/kit/logos`**. See the [logos guide](logos.md) for named imports and artwork sources.

| Component        | Purpose                            |
| ---------------- | ---------------------------------- |
| `AtmosphereLogo` | An app logo in color or monochrome |

## Mini-apps

Import from **`@atmo-dev/kit/tiles`**. See the [mini-apps guide](tiles.md) for the security
model, full screen and browser support.

| Component    | Purpose                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `TilePlayer` | A DASL web tile: its card (or a compact one), and the tile in place or over the page |

## Films and shows

Import from **`@atmo-dev/kit/watch`**. See the [films and shows guide](watch.md) for the data
helpers, links and the review link embed.

| Component           | Purpose                                                        |
| ------------------- | -------------------------------------------------------------- |
| `Rating`            | A 1–10 rating as half stars                                    |
| `RatingInput`       | Picking a rating in half stars                                 |
| `RatingSummary`     | The average rating with its spread, and friends’ average       |
| `PosterPlaceholder` | Title and year where a poster is missing                       |
| `PosterCard`        | A poster leading to its title, with optional stars and actions |
| `PosterGrid`        | Posters in a grid                                              |
| `ReviewCard`        | A review: poster, author, stars, text, spoilers and likes      |
| `ListCard`          | A list as a strip of posters with its name and size            |
