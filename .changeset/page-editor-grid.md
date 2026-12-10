---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page-editor/core` gets the grid layout, moved from Blento's editor: collision fixing, compaction, mirroring between the narrow and wide arrangements, which arrangement leads (read from the layout), and placing new cards. The editor's `setCell` uses it by default (`fixGridFor`), and its undo restores every cell that moved. The collision resolution is react-grid-layout's, vendored without React.
