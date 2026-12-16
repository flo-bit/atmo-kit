---
'@atmo-dev/kit': patch
---

The event editor keeps its form in one model and saves from a snapshot of it, so an edit made while a save is running is no longer written by that save. No change to its props or adapter. A save writes only the fields that were changed in the form; everything else, the Public or Unlisted choice included, is kept as the event's record has it.

Clearing an event's description in the editor now saves the event without one. Before, the old description and its facets stayed in the record. A description changed to text with no hashtags, links or mentions no longer keeps the old facets either.
