---
'@atmo-dev/kit': minor
---

`@atmo-dev/kit/page-editor/core` gets the document, commands and history: `createPageEditor(host, doc)` with `run`, `transaction` (coalescing by key), `undo`/`redo` (off while a save writes), `subscribe` and `save`; and `applyCommand` with exact inverses for every command (`insertNode`, `removeNode`, `moveNode`, `setCell`, `setCells`, `editCard`, `setStyle`, `replaceNode`, `addSection`, `moveSection`, `addPage`, `removePage`, `restorePage`, `setPage`, `setHome`, `setNavigation`, `setTheme`, `setSite`). `Commands.setStyle` now takes the look keys only (`surface`, `color`, `rotation`, `width`), and `restorePage` an optional `key`.
