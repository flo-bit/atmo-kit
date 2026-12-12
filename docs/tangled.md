# Tangled

Repositories, issues, commits, code and activity from [Tangled](https://tangled.org), git
hosting on the Atmosphere. Kit reads public data and holds no session: apps own sign-in,
permissions, routes and where records are written.

| Import                       | Contents                                                         |
| ---------------------------- | ---------------------------------------------------------------- |
| `@atmo-dev/kit/tangled-data` | Types, link parsing, reads, the star record. Safe on the server  |
| `@atmo-dev/kit/tangled`      | The same, plus link embeds, cards, the repository list, activity |

Kit carries the few record shapes it needs instead of depending on `@atcute/tangled`; use
that package alongside for the full lexicons.

## Links

`parseTangledLink(url)` reads links on tangled.org and the older tangled.sh, by handle,
`@handle` or DID; `tangledUrl(target)` builds them. Syntax only, nothing is fetched.

| Link                                  | `kind`                                      |
| ------------------------------------- | ------------------------------------------- |
| `/<owner>/<repo>`                     | `repo`                                      |
| `/<owner>/<repo>/issues/<n>`          | `issue`                                     |
| `/<owner>/<repo>/pulls/<n>[/<round>]` | `pull`                                      |
| `/<owner>/<repo>/commit/<hash>`       | `commit` (seven characters or more)         |
| `/<owner>/<repo>/blob/<ref>/<path>`   | `file`, with `#L10` or `#L10-20` as `lines` |
| `/strings/<owner>/<rkey>`             | `snippet`                                   |

Issues and pull requests share one number sequence: `/issues/<n>` of a pull request opens
the pull request, so `issue` and `pull` only say which page a link opens.

## Reading

```ts
import { getRepo, getRepos, getActivity } from '@atmo-dev/kit/tangled-data';

const repo = await getRepo('tangled.org', 'core', { fetch }); // null when there is none
const { repos, cursor } = await getRepos(did, { limit: 20 }, { fetch });
const { months } = await getActivity(did, { months: 6 }, { fetch });
```

Reads take a handle or DID and the caller's `fetch` and `signal`. A read resolves to `null`
when there is nothing to show, and throws `TangledError` when a server failed and after its
`timeout` (3000 ms by default, for the whole read). Handles resolve on the AppView set with
`configureAtproto`, and owner pictures come from its image CDN.

- `getRepo(owner, name)` and `getRepos(actor)`: description, language, stars, forks, open
  issues and pull requests where Tangled has them, and `source` for a fork (another Tangled
  repository, or an address elsewhere). A page of `getRepos` can be shorter than `limit`, as
  private repositories are left out: read on while there is a `cursor`.
- `getIssue(owner, name, number)`: an issue or pull request (`kind`), with `state` `open`,
  `closed`, `completed` (an issue closed as done), `merged` or `unknown`, author and comment
  count.
- `getCommit(owner, name, hash)` and `getFile(owner, name, ref, path, lines?)`.
- `getSnippet(actor, rkey)` reads both record forms: the current `org.tangled.snippet.string`
  (text in a blob) and the older `sh.tangled.string` (text inline), which Tangled's API lists
  in the current form.
- `getActivity(actor, { months })`: per UTC month, commits and the busiest repositories,
  repositories created or forked, issues and pull requests opened.
- `readTangledLink(link)` reads whatever a parsed link shows.

Files and snippets keep at most 400 lines and 64 KB (`MAX_CODE_LINES`, `MAX_CODE_BYTES`) and
cut lines over 1000 characters, ending them in `…`; `truncated` says when they did. Binary
files and files over 1 MB show nothing.

In the browser, handle, repository and profile lookups are shared between embeds for five
minutes; on the server every call fetches.

### Moderation

A read shows nothing (`null`, or an empty list) unless the AppView knows the accounts it shows
(a repository's owner, an issue's author, a snippet's author) and gives them no moderation
label. Taken-down accounts are missing from the AppView, so they show nothing either. When the
AppView cannot say, the read throws. A fork's source keeps only its DID when its owner is
hidden. Snippets show only when Tangled's API lists them, so whatever Tangled takes down is
not shown.

### Where reads go

Everything goes to Tangled's API (`api.tangled.org`) and the AppView, except:

- a commit linked by a short hash: only the repository's knot finds it (a full hash goes
  through the API);
- a snippet's text: it is on the author's PDS, found through their DID document (on
  `plc.directory`, or the author's own host for a `did:web`).

Whoever runs a knot or PDS sees who reads from it. So reads contact only those Tangled and
Bluesky run, unless `hosts` says otherwise: knots on `*.tangled.sh`, PDSes on
`*.host.bsky.network` and `tngl.sh` (`isTangledHost`). A read that needs another throws
`TangledHostError`; read it again with `hosts: 'any'` (any public HTTPS host) after a click or
on the app's server, or pass a function of the origin. Nothing but Tangled's API and the
AppView is contacted for a snippet before the API has listed it.

File text comes through `org.tangled.temp.git.getBlob`, as tangled.org's own raw links do, and
full-hash commits through `org.tangled.temp.git.listCommits`. Their namespace is `temp`:
Tangled may still change them.

On a server, the same caution applies as for [mini-apps](tiles.md): knots, PDSes and `did:web`
hosts are named in links and records, and only public HTTPS host names are contacted, but a
public name can still resolve to a private address.

## Link embeds

```ts
import { defaultLinkEmbeds, setLinkEmbeds } from '@atmo-dev/kit';
import { tangledLinkEmbeds } from '@atmo-dev/kit/tangled';

setLinkEmbeds(() => ({
	embeds: [
		...tangledLinkEmbeds(session ? { write, viewer: session.did } : {}),
		...defaultLinkEmbeds
	]
}));
```

Repositories, issues, pull requests, commits, lines of a file and snippets become cards (ids
`tangled-repo`, `tangled-issue`, `tangled-pull`, `tangled-commit`, `tangled-file`,
`tangled-snippet`). Each component loads with the first such link and reads when it is shown;
until then, and when there is nothing to show, the link stays as written. With `clickToLoad`
they wait for their Load button. `compact` (a chat) shows fewer lines of code and no
repository description. Their `data` loads them ahead with `loadLinkEmbedData`; on the server
it reads from any public host.

A link that needs a knot or PDS `hosts` leaves out (default `'tangled'`) shows a Load button of
its own and reads after the click. In chats, where anyone can post a link, consider
`clickToLoad` for the cards that read the most and show the linked text:

```ts
const reads = new Set(['tangled-commit', 'tangled-file', 'tangled-snippet']);
setLinkEmbeds(() => ({ embeds, clickToLoad: (embed) => reads.has(embed.id) }));
```

Code is highlighted like article code blocks, by file name, once the grammar has loaded; code
over 32,000 characters stays plain. A file cut short says which lines it shows.

## Stars

With both `write` and `viewer` (the signed-in DID), repository cards get a Star button; leave
both out while nobody is signed in. The writer is the app's, like Streamplace's:
`create(collection, record)` resolves with the new record's URI, and `delete(uri)` removes one.
The button looks up the viewer's star first and stays disabled until it knows; when the lookup
fails, a click looks again before it writes. Share one stable writer across cards and embeds
for the sign-in: buttons with the same writer, viewer and repository share a lookup and
optimistic state. Give every new sign-in a new writer, even for the same DID, so a late
rollback cannot replace a fresh lookup. A star shows at once and is taken back, with a
message, when the write fails. A stale index or lost response may still require reconciliation.
See [viewer interactions](interactions.md) for the guarded writer.

```ts
import { starRecord, starRepo, unstarRepo, getStar } from '@atmo-dev/kit/tangled-data';

starRecord(repo.did);
// { $type: 'org.tangled.feed.star', subject: { $type: 'org.tangled.feed.star#repo', identity }, createdAt }
const uri = await starRepo(write, repo.did);
await unstarRepo(write, uri);
```

Pass a function to `setLinkEmbeds` so that the embeds follow sign-in.

## Components

```svelte
<script lang="ts">
	import { TangledActivity, TangledRepoList } from '@atmo-dev/kit/tangled';

	// `repos` from getRepos(did), `months` from getActivity(did) (a TangledActivityResult).
	let { repos, months, write, viewer } = $props();
</script>

<TangledRepoList {repos} {write} {viewer} />
<TangledActivity {months} />
```

- `TangledRepoCard`: owner picture and handle (`owner={false}` leaves them out), description,
  language, counts, fork source, Star button (with `write` and `viewer`).
- `TangledIssueCard`, `TangledCommitCard`: what the embeds show.
- `TangledCode`: highlighted code with a copy button; `start` numbers the lines, `maxLines`
  folds the rest behind a button.
- `TangledRepoList`: one account's repositories, without repeating the owner.
- `TangledActivity`: months newest first, each with commits and the busiest repositories
  (`repos`, default 3), what was created or forked, and issues and pull requests opened
  (`items`, default 3 each).

Cards link to Tangled unless `href` gives the app's own page; a path stays in the tab.
