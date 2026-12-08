---
'@atmo-dev/kit': minor
---

Groups: a new `@atmo-dev/kit/groups` entry for Atmosphere Groups (`org.atgrp`) pages and lists, with `GroupAvatar`, `GroupHeader`, `GroupRow`, `GroupJoinButton`, `GroupTabs`, `GroupAbout`, `GroupMembers`, `GroupPosts`, `GroupEvents` and `GroupArticles`. They show what the app passes and call back for joining, leaving and admitting; nothing in them reads a group host. The types and helpers without UI are in `@atmo-dev/kit/groups-data`.

For admins and for posts that stay in a group: `GroupAboutEditor` (name, picture, description, website, who can join), `GroupTabSettings` (which content tabs a group has and who reads them), `GroupInviteForm`, `GroupPostActions` (reply, like and delete buttons), waiting invitations in `GroupMembers` (`invites`, `onwithdraw`, `busy`) and `onremove` on `GroupArticles`. `GroupJoinButton` takes `busy`.

`compressImage` takes the image types a server accepts as a fourth argument, and re-encodes a small file of any other type as WebP instead of returning it unchanged.

`postRecordImages(embed, src)` turns the images a post record embeds into an embed to show, with addresses the app chooses: for posts read as records, such as those in a group's space, whose images are on no public CDN.
