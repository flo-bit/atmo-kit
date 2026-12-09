# Page themes

Stored `page.atmo.theme` values in, CSS variables out. Pure functions, no framework, no Node or DOM
API: runs in Node, Workers and the browser.

```ts
import { resolveTheme, themeToCss, themeAttributes } from '@atmo-dev/kit/page-theme';
import '@atmo-dev/kit/page-theme/fonts/all.css'; // or only the fonts the page uses

const theme = resolveTheme(site.theme, page.theme); // page overrides the site per field
const css = themeToCss(theme); // `:root { --accent-50: …; --theme-card-radius: …; }` + dark
const attributes = themeAttributes(theme); // { class?: 'dark', 'data-preset': 'classic-1', … }
```

Put `css` in a `<style>` in the head and the attributes on `<html>`. The stylesheet contains only
values from fixed tables and numbers, never a stored string, so it is safe to inline.

Page code lives under `dist/page/`, which `theme.css` does not scan. An app that shows pages adds
its Tailwind sources after the kit theme:

```css
@import '@atmo-dev/kit/theme.css';
@import '@atmo-dev/kit/page.css';
```

## What the stylesheet sets

- `--accent-50 … --accent-950`, `--base-50 … --base-950`: the two ramps, under the names Kit's
  theme uses. Tailwind utilities such as `bg-base-200` and Kit's components keep working, and
  the palette classes on `<html>` (`pink`, `stone`) are no longer needed.
- `--theme-*`: one variable per role. Colours (`--theme-page-bg`, `--theme-text`,
  `--theme-card-bg`, `--theme-card-text`, `--theme-card-accent-bg`, `--theme-button-bg`, …) have a
  light and a dark value. The rest is the same in both: `--theme-font-body`,
  `--theme-font-heading`, `--theme-card-radius`, `--theme-button-radius`, `--theme-card-margin`,
  `--theme-card-padding`, `--theme-card-border-width`, `--theme-card-shadow`, …. The full list is
  `ColorTokens` and `SharedTokens` in `src/lib/page/theme/presets.ts`.
- `color-scheme`.

Scheme `light` or `dark` emits one set. `auto` emits both; `themeToCss(theme, { dark })` says what
switches: `'both'` (default: the browser preference unless `<html>` has `.light`/`.dark` or
`data-theme`, the same rule as Kit's `dark:` variant), `'class'` (Blento today: mode-watcher sets
`.dark`), or `'media'`. With a `selector` other than `:root`, the class may sit on an ancestor such
as `<html>`; a class on the element itself wins.

A card with its own colour (`node.style.color`) gets its own accent ramp:
`style={nodeColorVars(color)}` plus the `data-theme-scope` attribute. The colour roles are set
again on that element, so `--theme-card-accent-bg` follows the card's ramp. `nodeColorVars` takes
the stored value as it is and returns `{}` for anything that is not a colour.

## Resolution

Renderer default → site theme → page theme, per field (`mergeTheme`). Then:

- A stored value wins over the preset's value for that field. The preset fills fields that are
  missing or hold an unknown value.
- The preset supplies what the vocabulary cannot express: which step of the ramps each role uses
  in light and dark, shadows, weights.
- An unknown preset id renders the stored values with the lexicon defaults and the generic look.
- No theme at all is `classic-1` with `pink` and `stone`.

`presetTheme(id, { accent, base })` is the complete stored theme an editor writes when the user
picks a preset.

## Presets

| id          | fonts                          | radii  | surface    | density    | look                                                             |
| ----------- | ------------------------------ | ------ | ---------- | ---------- | ---------------------------------------------------------------- |
| `classic-1` | Geist                          | `xl`   | `flat`     | `normal`   | today's Blento, unchanged                                        |
| `minimal-1` | Source Serif 4 headings, Geist | `sm`   | `flat`     | `spacious` | white page, no card backgrounds, pale accent cards, dark buttons |
| `playful-1` | Nunito                         | `full` | `elevated` | `normal`   | accent-tinted page and cards on a solid offset shadow            |
| `mono-1`    | Geist Mono                     | `none` | `bordered` | `compact`  | square, hairline borders in the text colour                      |

Each preset also defines the other two surface styles, so the user may change `surface` alone.

## Colours

A stored colour is `{ r, g, b, name? }`.

- **Known name** (the 26 Tailwind 4.3 palettes; `sand` and `sage` are Kit's aliases for `taupe` and
  `olive`): the exact Tailwind ramp. The name wins over the RGB value. `src/lib/page/theme/palettes.ts`
  is generated from `tailwindcss/theme.css` (`pnpm page:palettes`), which is where the kit's colours come
  from today.
- **No name, or an unknown one**: a ramp derived from the RGB value in OKLCH (`deriveRamp`).
  - Accent: the seed is step 500 and its hue is kept on every step. Its lightness is used as is
    when inside the range of the named palettes at 500 (0.585 to 0.795), else moved to the nearest
    edge. Lighter steps go towards white and darker ones towards black in the proportions of the
    average named ramp, each kept inside the lightness range the named palettes span at that step
    (step 700 at most 0.515). Chroma is the seed's times the average chroma curve. A step outside
    sRGB is brought in by lowering chroma only.
  - Base: a tint. Lightness is the average neutral curve whatever the seed; the seed gives the hue
    and at most 0.05 chroma. Black, white and grey give pure greys, close to `neutral`.
  - Because derived steps stay inside the lightness ranges of the named ones, the contrast a preset
    has on named palettes holds for derived ones (tested for 216 accents on 5 bases).

**Dark** is not a second ramp. Both schemes use the same two ramps; the preset says which step
each role takes in each scheme (classic-1: page `base-50` in light and `base-900` in dark, card
`base-200` at 50% and `base-950` at 50%, accent card `accent-400` and `accent-500`, …).

`contrastPairs(theme)` returns the WCAG contrast of every text role on its surface, for an editor
that wants to warn about a colour choice.

## Fonts

A fixed set, self-hosted, no font CDN. Each font is an npm package of woff2 files
(`@fontsource-variable/*`, dependencies of the kit); the stylesheets in `page-theme/fonts/` import their
`@font-face` rules and the app's bundler ships the files with the app's own assets.

| stored `family`  | generic   | stylesheet                                          |
| ---------------- | --------- | --------------------------------------------------- |
| `Geist`          | `sans`    | `@atmo-dev/kit/page-theme/fonts/geist.css`          |
| `Source Serif 4` | `serif`   | `@atmo-dev/kit/page-theme/fonts/source-serif-4.css` |
| `Geist Mono`     | `mono`    | `@atmo-dev/kit/page-theme/fonts/geist-mono.css`     |
| `Nunito`         | `rounded` | `@atmo-dev/kit/page-theme/fonts/nunito.css`         |

`@atmo-dev/kit/page-theme/fonts/all.css` imports all four. That is the simple choice: the rules carry
`unicode-range` and `font-display: swap`, so a browser downloads a file only when text on the page
uses that font and script.

Fallback: a family outside the set resolves to the font of its `generic`; an unknown generic is
`sans`. Every `font-family` value ends with the system fonts of the generic, which is also what
shows while a file loads or when it is missing.

## Tests

`src/tests/page-theme.spec.ts`: every palette name resolves to its exact ramp, pinned ramp values,
derived ramps (monotone, in gamut, seed at 500), per-field page overrides, unknown and hostile
stored values, fonts, the emitted CSS, and WCAG AA for every preset but `classic-1`, whose
below-AA pairs are pinned. `scripts/test-page-package.mjs` loads the built entry in plain Node.
