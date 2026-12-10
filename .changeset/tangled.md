---
'@atmo-dev/kit': minor
---

Add `@atmo-dev/kit/tangled` and `@atmo-dev/kit/tangled-data` for [Tangled](https://tangled.org). The data entry (no Svelte, safe on the server) parses Tangled links (repositories, issues, pull requests, commits, file lines, snippets) and reads them with the caller's `fetch`: `getRepo`, `getRepos`, `getIssue`, `getCommit`, `getFile`, `getSnippet` (both the current `org.tangled.snippet.string` and the older `sh.tangled.string`), `getActivity` and `getStar`, plus `starRecord`, `starRepo` and `unstarRepo` through the app's `RecordWriter`. Reads time out after 3000 ms, show nothing of accounts the AppView hides or does not know, and contact only knots and PDSes that Tangled or Bluesky runs unless `hosts` allows more. The UI entry adds `tangledLinkEmbeds` (cards for each kind of link, with an optional Star button) and `TangledRepoCard`, `TangledIssueCard`, `TangledCommitCard`, `TangledCode`, `TangledRepoList` and `TangledActivity`.
