# Atmo Kit

Svelte 5 and Tailwind CSS 4 components for Atmosphere apps.

Buttons, forms, navigation, login UI, profiles, posts, photos, event UI, and film reviews.
Apps own authentication, data fetching, routes, and persistence.

## Installation

```sh
pnpm add @atmo-dev/kit
```

Import the theme after Tailwind in your global CSS:

```css
@import 'tailwindcss';
@import '@atmo-dev/kit/theme.css';
```

Apply `class="atmo zinc pink light"` (or `dark`) to `<html>`. Omit `light`/`dark`
to follow browser preferences. Kit supplies `dark:`; no app-specific variant is
needed. See [colors and dark mode](docs/colors.md).

Import components from `@atmo-dev/kit`; event components use `@atmo-dev/kit/events`,
the mini-app player `@atmo-dev/kit/tiles`, and atmo.watch's reviews, ratings and posters
`@atmo-dev/kit/watch` (see [films and shows](docs/watch.md)).
Tangled repositories, issues, commits and code have their own entry,
`@atmo-dev/kit/tangled` ([guide](docs/tangled.md)).

[Atmosphere logos](docs/logos.md) have separate `@atmo-dev/kit/logos` and
`@atmo-dev/kit/logos-data` entries. Browse `/logos` locally. Brand artwork is
not covered by Kit's MIT license; review [permissions](src/lib/logos/NOTICE.md) before release.
The installed package includes `dist/logos/NOTICE.md` and `dist/logos/sketchyicons-NOTICE.txt`.

[Stickers](docs/stickers.md) with light-catching materials use `@atmo-dev/kit/stickers`; the
record helpers and the canvas renderer are also at `@atmo-dev/kit/stickers-data` and
`@atmo-dev/kit/stickers-render`.

See the [component overview](docs/components.md) and [guides](docs/README.md)
for available components, examples, and integration details.

## Content Security Policy

`PaletteApply` and the event page and editor add a small inline script to `<head>` that sets
the palette before paint. Its body is the same on every page, so a CSP can allow it by hash:

```js
import { kitInlineScriptHashes } from '@atmo-dev/kit/csp';

// svelte.config.js / vite.config.ts
csp: { mode: 'hash', directives: { 'script-src': ['self', ...kitInlineScriptHashes] } }
```

In a raw header, quote each hash: `'sha256-…'`.

## Development

```sh
corepack pnpm install --frozen-lockfile
pnpm dev
```

Browse `/components` for visual previews of every public component. Select one
for its interactive example at `/components/<name>`. The combined playgrounds
remain at `/`, `/examples`, `/navigation`, `/login`, `/legal`, and `/data`.

Run `pnpm lint`, `pnpm check`, `pnpm test:ci`, and `pnpm build` to validate changes.
See [development](docs/development.md) for tests and package checks, and
[releases](.changeset/README.md) for publishing.

## License

[MIT](LICENSE).
