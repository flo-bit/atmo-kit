# Events

Import shared event UI from the dedicated events entry:

```svelte
<script lang="ts">
	import { EventEditor, EventView, EventCard } from '@atmo-dev/kit/events';
	import type { EditorAdapter, EditorViewer } from '@atmo-dev/kit/events-data';

	let { adapter, viewer, event, data, pageUrl } = $props();
</script>

<EventCard {event} />
<EventEditor {adapter} {viewer} eventData={event} actorDid={event.did} rkey={event.rkey} />
<EventView {adapter} {viewer} {data} {pageUrl} />
```

- `@atmo-dev/kit/events`: event cards, views, editor, RSVP/attendee/comment UI, starter-pack actions, conference timetable, VOD player/transcript. General-purpose date/time controls and `ImageDropper` are core exports from `@atmo-dev/kit`; their existing event-entry exports remain compatibility aliases. Event backgrounds and editor sections stay internal.
- `@atmo-dev/kit/events-data`: structural event types, adapter contracts, conference/date helpers, URL helpers, theme values, linked-record types and thumbnail selection. This entry is safe in plain Node and server routes: no Svelte, CSS, maps or players are loaded. Browser helpers such as `compressImage` only access browser APIs when called.
- `@atmo-dev/kit/events/editor`: `buildEventRecord` and `buildThumbnailMedia` for hosts that need explicit record construction. This separate entry includes browser-oriented thumbnail code; it is not part of the pure data API.

Event descriptions are Markdown with AT Protocol facets. Parse them on the server and pass the result as `data.description`, so the Markdown parser stays out of the client bundle:

```ts
import { parseRichText } from '@atmo-dev/kit/richtext';

const description = event.description
	? parseRichText(event.description, { facets: event.facets, markdown: true, detectLinks: true })
	: null;
```

Pass a `signedOutRsvp` snippet to `EventView` to replace the login message and button inside the RSVP panel. It appears only for signed-out viewers when the event accepts RSVPs in Kit.

`data.attendees` can be a sample: pass the RSVPs hydrated onto the event record together with the indexed `goingCount`/`interestedCount`, and give `EventView` a `loadAttendees` callback. The avatar strip renders from the sample, and the complete lists are fetched the first time someone opens one, only when the counts exceed the sample. The loader must reject if either group fails: Kit keeps the sample and retries on the next open; a successful empty result is treated as final.

Supply `data.viewerRsvpStatus` for signed-in viewers even when they are absent from the sample. `EventView` uses that known status to update counts after successful RSVP changes, independently of sample membership. A late attendee load preserves those local changes. When using `EventAttendees` directly with partial lists, pass the known previous status as the optional second argument to `addAttendee(attendee, previousStatus)` or `removeAttendee(did, previousStatus)`; pass `null` for no previous RSVP. Omitting the argument retains membership-based behavior for callers with complete lists.

For an event hosted by a group's account, set `data.hostProfile.kind` to `'group'` (the kit never sets it), so "Hosted By" shows a group icon instead of a person when the group has no picture.

Without `data.description`, `EventView` shows the description as plain text with facet links. Description headings render one level below the event title, and the Bluesky share card uses `richTextToPlainText(description)`. Conference schedules show talk descriptions as short previews: pass `conferenceTalkDescriptions`, plain text keyed by talk URI, so Markdown syntax does not appear there. See [Rich text](social.md#rich-text) for what is supported.

Descriptions use the app's [link embeds](social.md#link-embeds), and `EventEditor` edits them with `RichTextEditor`, showing the same formatting and embeds while typing. A link to a Bluesky post alone on its own line of a description (also on mu, Blacksky and Witchsky, or any client added to `socialClients`) is shown as the post itself. It is read in the browser from the public AppView set with `configureAtproto`; posts that are missing, hidden from logged-out viewers, or carry a moderation label (on the post, its author, or anything it quotes, at any depth) stay ordinary links. Clicking the post opens it in the viewer's preferred social client.

A label counts when it comes from a moderation service, or when the account applied it to itself and it is a system label (`!no-unauthenticated`, `!hide`, …) or a content warning (`porn`, `sexual`, `nudity`, `graphic-media`). Other self-applied labels, such as `bot`, describe the account and do not keep its posts from being shown.

`EventComments` applies the same rule to the comment thread: a labeled reply is left out together with the replies beneath it.

A link to a profile on one of those clients, alone on its line, is shown as a small card with avatar, name and handle, under the same rules.

A link to another event page (`/p/<handle or DID>/e/<rkey>` on `https://atmo.rsvp` or the page's own origin), also alone on its line, is shown as an `EventCard` when the adapter's `linkedRecords` supplies `getEvent(actor, rkey)`. The host decides which events that returns; anything it rejects stays a link. `parseEventLink` from `@atmo-dev/kit/events-data` recognizes these links.

`EventEditor` accepts an optional `eventPage` snippet after linked records. The app owns the controls and their state, validates the selected page, and adds or preserves its record field in `adapter.putRecord`. Edits start from `eventData`, so an existing `atmoPage` present there is retained unless the adapter removes or replaces it. If the app supplies a projection without that field, restore the original reference in the adapter. Recurrences are new records with new keys and `recurringEventOf`; they do not inherit custom fields automatically. Decide explicitly whether `adapter.putRecord` should add a reference to each occurrence. See [connected tiles](tiles.md#connected-tiles-opt-in).

Semble collections in `uris` get a **Collections** tab, loaded on its first visit, when the adapter's `linkedRecords` supplies `getSembleCollection`; `listSembleCollections` adds the viewer's own collections to the editor's picker. Without them, collection links stay ordinary links. See [Photos and linked media](media.md).

Event components read Bluesky's public AppView and CDN by default. Apps using other services call `configureAtproto({ appview, cdn })` from `events-data` once, before rendering, on both the server and the client (for example at the top of the root layout).

Event cards and covers prefer native `media` images, then an HTTPS `poster.url`, then a URI named `Event Image` (laugh.town compatibility). `getEventExternalImage(event)` from `events-data` returns `{ url, alt, aspectRatio? }` or `null`, validating URLs and optional poster dimensions. It performs no IO; apps must apply their own allowlist/redirect policy before fetching an external image server-side.

When a new event is created with the default cover the editor gives it, and the host hasn't chosen a cover, a failed upload of that cover saves the event without it, unless the adapter refused the upload with an `EventSaveError`. Any other cover that fails to upload, an image or a preset the host picked, fails the save, so it is never left out silently.

### Local drafts

`EventEditor` can keep unsaved changes in the browser's localStorage, so leaving the page, a reload or a closed tab doesn't lose them. It is off by default. Turn it on with `draftKey`, a string that names the signed-in account, where the event is posted and which event it is:

```svelte
<!-- A new event of your own. -->
<EventEditor draftKey={`${account.did}:new`} eventData={null} ... />
<!-- A new event posted as a group: the person, then the group. -->
<EventEditor draftKey={`${account.did}:group:${group.did}:new`} eventData={null} ... />
<!-- An existing event. -->
<EventEditor draftKey={`${account.did}:${event.uri}`} eventData={event} ... />
```

`account.did` is the account that is signed in, never `viewer.did`, which can be a group several people post as. A new event's key has no record key in it when the page makes a new one each visit, so the draft is found again. Nothing is stored while `viewer.isLoggedIn` is false. Pass no `draftKey` where drafts must not be kept, for example a shared device.

The key is read once, when the editor mounts. If the account, the group or the event changes, render a new editor with `{#key draftKey}`. The old one stops reading, writing and removing drafts as soon as its key changes, and asks before the page is closed if it still has unsaved changes. Two editors on one page with the same key share one draft; give each its own key.

There is one draft per key, whatever the visibility. It stores the fields that differ from what the editor loaded, the visibility they were written under, and which version of the event they were made to. Nothing is sent anywhere.

- Same visibility: the draft is put onto the loaded values, with one line that says so and a Discard button. If the event was saved elsewhere since, its cover included, the line says so; fields the draft did not change show and save as the event has them now.
- Another visibility: nothing of the draft is shown and the visibility does not change. The line offers Restore and Discard. Restore asks for the visibility through the normal choice, `confirmVisibility` included, and the form takes no edits while the page asks. Only once the answer is yes, and that visibility is still offered and available, the visibility is still what it was, the offer is the same and the key unchanged, does the visibility switch and the draft go onto the loaded values. Otherwise the form and the offer stay as they were. A later choice on the switch supersedes an answer still on its way. Restore is left out when that visibility is not offered or `unavailable`. Changes typed while the offer shows are not merged into it or stored; the line warns that Restore replaces them, and the browser asks before the page is closed.
- A `prefill` takes precedence over an older draft for the same key, which stays stored until the prefilled form is edited. The draft then holds all of the imported values, `additionalData` included. Once a restored draft is undone back to the loaded values or discarded, its `additionalData` and version go with it and are not saved. Without a `draftKey`, a prefill's `additionalData` is saved as before.
- A picked cover image is not stored. After a restore the line asks to add it again. A preset, the event's own cover and a removed cover are kept.

With a `draftKey`, the form is `inert` and `aria-busy`, and its dialogs and pickers change nothing, from Publish or Save until the upload, the write, `notifyUpdate` and `onSaved` are done, so nothing is typed that the page's navigation after the save could lose. Without one it stays open while it saves, as before; either way the save is of the form as it was submitted. If the editor stays on the page after a save, what was saved is the new starting point: undo and Discard go back to it, and the next save writes only what changed since.

The draft is removed after a successful save or a delete, on Discard, and when the form is back to its loaded or last saved values. It stays after a failed save. A tab removes only the version of the draft it wrote last, never a newer one from another tab, and the browser asks before the page is closed when that version is no longer the stored one. Drafts older than 30 days and beyond the 20 newest are dropped; unreadable ones are ignored. Where storage is unavailable or full, the editor works without drafts, and the browser asks before a page with unsaved changes is closed or reloaded.

### Importing into an open editor

A page that imports events from elsewhere can open the editor for a new event at once and fill it in later, without rendering it again. Take the editor with `bind:this` and call its two methods; the page keeps the import's UI and fetching.

```svelte
<script lang="ts">
	let editor: ReturnType<typeof EventEditor> | undefined = $state();

	async function onImported(prefill: EventEditorPrefill) {
		const state = editor?.getImportState();
		if (state === 'blocked') return showError();
		const allowReplace = state === 'replace' && (await confirmReplace());
		if (!editor?.importEvent(prefill, allowReplace)) showError();
	}
</script>

<EventEditor bind:this={editor} eventData={null} draftKey={`${account.did}:new`} ... />
```

`getImportState()` says what an import would do now:

- `'empty'`: the form is a new event's and holds no work. Import without asking.
- `'replace'`: an import would replace work: any change to the form, the visibility aside (text, dates, mode, theme, links, location, a picked cover image), an earlier import or `prefill`, a restored or offered draft, or a draft another tab stored under the same key. Ask the host first.
- `'blocked'`: nothing can be imported now. The event exists or was published from this editor, the editor is not mounted yet or any more, the host is signed out, its key changed, or a save, a delete, the delete confirmation or a question to the page (`confirmVisibility`, a draft's Restore) is on its way.

`importEvent(prefill, allowReplace)` checks the state again and returns true once it replaced the form, or false when it changed nothing: blocked, `'replace'` without `allowReplace`, a prefill with a date or timezone that can't be read, a draft another tab stored under the key since the page last called `getImportState()`, or storage that refused the import while an earlier draft is still stored. Call `getImportState()` when the host starts an import, and again after a false: if another tab stored a draft meanwhile, it now says `'replace'`, and the page asks before it imports. Both are synchronous. An import replaces every field: what the prefill leaves out is set as for a new event, with the default theme (or `initialTheme`), the default cover, no location or links, the viewer's timezone and the dates the form opened with. Its `additionalData` replaces any earlier extras; without it, none are saved. The visibility stays as it is, and so do the adapter and the switch's options.

The import counts as an edit of a blank new event. With a `draftKey`, it is stored at once as the key's draft, in one write over any older one, before the form changes, so a reload brings back the import and nothing from before it. If it can't be stored, the older draft and the form stay; where storage holds no draft for the key, as when it is switched off, the import still goes into the form. An imported start, end or timezone is kept in the draft even when it matches the dates the form opened with, so it comes back unchanged later. The title and description editors start again with the imported text, so undo there does not bring back the text before the import. Undone back to a blank form or discarded, it and its extras go; publishing removes the draft. A picked cover image is never stored: after a reload the line asks to add it again. Without a `draftKey`, the import's extras are saved unless it is undone.

The `prefill` prop works as before. It is read once, when the editor mounts, and counts as an earlier import, so `getImportState()` then says `'replace'`. An existing event can't be imported into.

Apps implement `EditorAdapter` for authentication prompts, repository IO, uploads, save/delete navigation, and optional linked-record transport/indexing notifications. Keep sessions, Cloudflare bindings, app routes, server endpoints, caching and moderation in the app. The editor/view never imports a consumer's app state. See `EventViewData` and `EditorAdapter` in the public types for the data and callback contracts.

To tell the person why a save was refused, for example that they may no longer post events there, the adapter's `putRecord` or `uploadBlob` throws `EventSaveError` from `events-data`. The editor stops the save and shows the message beside the save button, so word it for that person: what happened, and what they can do about it. Never pass raw upstream or server error text into it; write the message yourself. The editor puts it on one line and cuts it at about 300 characters. Other errors, and an `EventSaveError` with a blank message, get the editor's own message.

An app that only shows events as cards, or event links as cards in its own text, imports from `@atmo-dev/kit/events/card` instead. That entry has `EventCard`, `eventLinkEmbed` and `loadAtmoRsvpEvent` and none of the map or player code, so it needs no optional peers:

```ts
import { defaultLinkEmbeds, setLinkEmbeds } from '@atmo-dev/kit';
import { eventLinkEmbed } from '@atmo-dev/kit/events/card';

// Links to atmo.rsvp events, read from its public index in the browser.
setLinkEmbeds({ embeds: [eventLinkEmbed(), ...defaultLinkEmbeds] });
```

Pass `loadEvent` (and `origins`) for events from another index. A card whose link leaves the app opens in a new tab.

Full event UI requires optional peers (ordinary Kit consumers do not):

```sh
pnpm add maplibre-gl@^6.16.0 svelte-maplibre-gl@^2.2.1
```

`EventView` fetches the map code only when it shows a map: for an event with coordinates, in a browser with WebGL2. The address and the map links never wait for it, and stay if it cannot be fetched.

The editor for posting to Bluesky is fetched when the share dialog opens for a viewer with `canPostToBluesky`, so people who only read an event never download it. If it cannot be fetched, the dialog says so and offers Bluesky's own compose page. A post written there has only the text and its link: the event card is not attached, and a host's post is not linked as the event's comments.

The editor is not requested while the browser reports being offline, even if a copy is in the HTTP cache or was used earlier on another event. Once the open dialog has it, it opens offline too. Pressing the button again once online opens it. When a request fails while the browser reports being online (a 503, or a connection that drops unnoticed), WebKit (Safari) keeps failing for that tab: in tests a reload did not help, a new tab did.

Import `theme.css` as shown in [Installation](../README.md#installation); it scans the packaged event components too, so no separate Tailwind source path is needed. Event exports are intentionally absent from the main Kit entry.

Links inside the event components follow the host's routes. Set `urls` on the adapter for an app whose pages live elsewhere; anything left out keeps the RSVP app's default:

```ts
const adapter: EditorAdapter = {
	urls: {
		profile: (actor) => `/profile/${actor}`, // default /p/:actor
		event: (actor, rkey) => `/profile/${actor}/event/${rkey}`, // default /p/:actor/e/:rkey
		edit: () => null, // default: the event's page + /edit; null hides "Edit Event"
		talks: () => null // default: the event's page + /talks; null hides "Manage talks"
	}
	// …
};
```

`profile` is used for the host, attendees added by an RSVP and mentions in the description; `event` for the share link, a talk's parent conference and timetable entries. Attendee links in `EventViewData` are the app's own, and `resolveEventUrls(adapter.urls)` from `events-data` builds them the same way. Speakers link to Bluesky.

Other host defaults remain: `/api/geocoding`, Bluesky's public comments API, the `?created` share flow and RSVP's `createdWith` identifier. Hosts need compatible endpoints for those; `shareUrlOverride` changes outbound share links.

A page can also show and edit an event that is not public, such as a record in a permissioned space. `EventCard` takes `href` for a card whose page is not `/p/:actor/e/:rkey` (a card has no adapter, so it does not read `urls`). `EventView` takes `share={false}`, so no share dialog opens after `?created` or an RSVP of Going. In `EditorAdapter.features`, `images: false` removes the cover image section and uploads no image, and `visibility: false` hides the Public / Unlisted switch and leaves the record's `preferences` unchanged.

The switch offers Public and Unlisted. A page that can keep an event private passes `visibilityOptions={['public', 'unlisted', 'private']}` and binds `visibility` to follow the choice, then saves a private event its own way, for example with another adapter while it is `'private'`. `confirmVisibility` is called with the new choice before it changes, so the page can ask the host first; returning `false`, or a promise of `false`, keeps the current choice. Only a public event is saved with `showInDiscovery: true`. For an existing event, the editor sets `visibility` to `'public'` or `'unlisted'` from the record, but keeps `'private'`, since the record can't tell Private from Unlisted: a page that knows the event is private sets `visibility` to `'private'`, before or after the editor mounts. `EventVisibility` from `events-data` is its type.

A page whose choices mean something else words them itself, with an option in place of a string: `{ value: 'private', label: 'Members only', description: "Only the group's members can see it." }` names the private choice on the switch and the line under it while it is picked, where it means a group's members rather than people the host invites. Leaving out `label` or `description`, or leaving it blank, keeps the kit's words. The words change nothing else: the choice is still `'private'` in `visibility` and `confirmVisibility`, and only `'public'` is saved in discovery, so don't give `'public'` words that say otherwise. `unavailable` shows a choice this host can't pick, with the reason: `{ value: 'public', unavailable: "Your role doesn't let you post public events." }` disables that choice and shows the reason under the switch, as the choice's description for screen readers, so write the reason so it names the choice; choices with the same reason share one line. The editor starts on `'public'`, so a page where Public is unavailable sets `visibility` to a choice the host can pick; while the current choice is unavailable, the editor doesn't save and shows the reason. `EventVisibilityOption` from `events-data` is the option's type.

`EventView`, `EventCard` and `EventEditor` load the images in an event's `media` from the CDN set with `configureAtproto`, by `getCDNImageBlobUrl`. A page whose event's pictures must not reach a public CDN passes `mediaUrl`, a function of `{ did, blob }` that returns the image's address (or `null` to leave that image out), such as a route of its own that serves the picture only to people who can see the event. `EventMediaUrl` from `events-data` is its type. External images (`poster`, `Event Image`) are not affected; leave them out of `eventData` if they shouldn't load.

`EventCoverArt` from `@atmo-dev/kit/events` renders a decorative square SVG in its parent, including during SSR. For example, `<EventCoverArt seed={event.uri} name={event.name} date={shortDate} />` chooses a stable discovery design, favoring Swiss and Modular. Pass a short date like `Jan 09, 2027` formatted in the event's time zone. Set `design="swiss"` to choose a design yourself or `accent="violet"` to use an event accent instead of the seeded palette. `eventCoverDesigns` and `EventCoverDesign` list the keys and their type, also available from `events-data`. The component does not read media or decide which events should show generated art. Do not treat unmarked images as defaults.

A new event's editor starts with a stable, textless design based on the record key, so automatic image uploads never disclose the event name or date. The host can pick or shuffle designs, upload an image or remove the cover. Presets with text include event details in the uploaded image, which can be public even when the record is private. Preview and PNG export use the same SVG. When that default is saved, its entry in `media` carries `atmoGenerated: 'default'`, so an app can tell it from a cover the host chose, for example to leave it out of a custom invitation. Nothing else is marked: an uploaded image, a prefill's image or a preset the host picked (the same one included) is saved without the field. An unchanged cover keeps its entry as it is, mark included, and a cover that replaces it gets a new entry without one. Kit renders marked covers like any other.

`eventData.uri` is the address of the event record the page shows, and the kit names the event by it: an RSVP answers it, the calendar file uses it as the event's UID, the schedule shows the talks whose parent it is, and the editor reports it after a delete. A record in its creator's repo has the address `at://<did>/community.lexicon.calendar.event/<rkey>`, and the kit builds that itself when `uri` is empty. A page showing a record stored anywhere else, such as in a space, must set `uri` to that record's own address, or its RSVPs answer a record that doesn't exist.

Event browser tests are in `src/tests/events`; run `pnpm test:unit --run --project events`. `pnpm test:package` checks the actual built server entry and its runtime import graph without Vite aliases.
