---
'@atmo-dev/kit': minor
---

`ArticleView`'s `cover` and `RichText`'s `imageSrc` accept a `SizedImage` (`src`, `srcset`, `sizes`, `width`, `height`, `loading`, `fetchpriority`), so apps can reserve an image's space before it loads and serve resized versions. Unsafe addresses and malformed candidates are dropped, and tall images in articles keep their proportions. `sizedImage` (from `@atmo-dev/kit/media`) normalises one. Plain addresses work as before.
