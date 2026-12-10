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

Reads take a handle or DID and go to Tangled's API (`api.tangled.org`), the repository's knot
for commits and files, and the author's PDS for snippet text, with the caller's `fetch` and
`signal`; there are no built-in timeouts. Handles resolve on the AppView set with
`configureAtproto`, and owner pictures come from its image CDN. A read resolves to `null` when
there is nothing to show and throws `TangledError` when a server failed.

- `getRepo(owner, name)` and `getRepos(actor)`: description, language, stars, forks, open
  issues and pull requests where Tangled has them, and `source` for a fork (another Tangled
  repository, or a git URL elsewhere). One request each, after the handle.
- `getIssue(owner, name, number)`: an issue or pull request (`kind`), with `state` `open`,
  `closed`, `completed` (an issue closed as done) or `merged`, author and comment count.
- `getCommit(owner, name, hash)` and `getFile(owner, name, ref, path, lines?)`, from the knot.
  Files show at most 400 lines; binary files and files over 1 MB show nothing.
- `getSnippet(actor, rkey)` reads both record forms: the current `org.tangled.snippet.string`
  (text in a blob) and the older `sh.tangled.string` (text inline). The current form wins.
  Tangled's API also shows older snippets in the current form, but their blob is not on the
  PDS; then the older record is read.
- `getActivity(actor, { months })`: per UTC month, commits and the busiest repositories,
  repositories created or forked, issues and pull requests opened.
- `readTangledLink(link)` reads whatever a parsed link shows.

In the browser, handle and repository lookups are shared between embeds for five minutes; on
the server every call fetches.

## Link embeds

```ts
import { defaultLinkEmbeds, setLinkEmbeds } from '@atmo-dev/kit';
import { tangledLinkEmbeds } from '@atmo-dev/kit/tangled';

setLinkEmbeds(() => ({
	embeds: [...tangledLinkEmbeds({ write, viewer: session?.did }), ...defaultLinkEmbeds]
}));
```

Repositories, issues, pull requests, commits, lines of a file and snippets become cards (ids
`tangled-repo`, `tangled-issue`, `tangled-pull`, `tangled-commit`, `tangled-file`,
`tangled-snippet`). Each component loads with the first such link and reads when it is shown;
until then, and when there is nothing to show, the link stays as written. With `clickToLoad`
they wait for their Load button. `compact` (a chat) shows fewer lines of code and no
repository description. Their `data` loads them ahead with `loadLinkEmbedData`.

Code is highlighted like article code blocks, by file name, once the grammar has loaded.

## Stars

With `write`, repository cards get a Star button. The writer is the app's, like
Streamplace's: `create(collection, record)` resolves with the new record's URI, `delete(uri)`
removes one, and both reject when nobody is signed in. Pass `viewer` (the signed-in DID) so
the button finds an earlier star. A star shows at once and is taken back when the write fails.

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

	// `repos` from getRepos(did), `months` from getActivity(did), e.g. in a load.
	let { repos, months, write, viewer } = $props();
</script>

<TangledRepoList {repos} {write} {viewer} />
<TangledActivity {months} />
```

- `TangledRepoCard`: owner picture and handle (`owner={false}` leaves them out), description,
  language, counts, fork source, Star button.
- `TangledIssueCard`, `TangledCommitCard`: what the embeds show.
- `TangledCode`: highlighted code with a copy button; `start` numbers the lines, `maxLines`
  folds the rest behind a button.
- `TangledRepoList`: one account's repositories, without repeating the owner.
- `TangledActivity`: months newest first, each with commits and the busiest repositories
  (`repos`, default 3), what was created or forked, and issues and pull requests opened
  (`items`, default 3 each).

Cards link to Tangled unless `href` gives the app's own page; a path stays in the tab.
