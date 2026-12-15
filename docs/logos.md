# Atmosphere logos

Browse `/logos` with `pnpm dev`. Review [sources and permissions](../src/lib/logos/NOTICE.md) before distributing any artwork.
In the installed package, see `dist/logos/NOTICE.md` and `dist/logos/sketchyicons-NOTICE.txt`.

```svelte
<script lang="ts">
	import { AtmosphereLogo, bluesky, atmoPage, type Logo } from '@atmo-dev/kit/logos';

	const choices = new Map<string, Logo>([
		['bluesky', bluesky],
		['page', atmoPage]
	]);
	let { brand }: { brand: string } = $props();
</script>

<AtmosphereLogo logo={choices.get(brand)} size={32}>
	{#snippet fallback()}Unknown app{/snippet}
</AtmosphereLogo>

<AtmosphereLogo logo={bluesky} mono alt="" /> Bluesky
```

Named imports keep unused artwork out of production bundles. No logos are exported by Kit's root. The default size is 24 pixels and the default accessible name is the brand name. Pass `alt=""` beside visible text. Missing logos render the optional `fallback` snippet or nothing.

`mono` uses the monochrome variant as a `currentColor` mask for every brand. Atmo marks use individual Sketchyicons glyphs without the colored tiles. Monochrome-only marks always use the mask. For original dark artwork on a dark surface, add a light backing or use `mono`. Images are isolated SVG data URLs, including during SSR. Allow `data:` in `img-src` and inline style attributes for masks if using CSP. Use only Kit logo objects, not arbitrary remote values.

## Without Svelte

```ts
import { mu, eurosky, type LogoId } from '@atmo-dev/kit/logos-data';

const id: LogoId = mu.id;
const images = [mu, eurosky].map(({ name, src }) => ({ alt: name, src }));
```

`src` is always available, `hasColor` indicates original color availability, and `mono` is the monochrome image URL. For a full gallery only, `import * as logos from '@atmo-dev/kit/logos-data'` and use `logos[id]` with a known `LogoId`. IDs match named exports. Importing the whole catalog includes all artwork.

Brands are not activity signals. Apps own any mapping to a record format, namespace or profile. A Bluesky record does not identify a writing client such as Mu. The `atmoApps` mark represents the atmo minis store, not every DASL mini.
