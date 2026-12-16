import { readFileSync, existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { catalog } from '../playground/catalog.js';
import { demoGroups, isolatedDemos } from '../playground/gallery/registry.js';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

it('lists every public Svelte component exactly once with its real source and entry point', () => {
	const entries = [
		['@atmo-dev/kit', 'src/lib/index.ts'],
		['@atmo-dev/kit/events', 'src/lib/events.ts'],
		['@atmo-dev/kit/articles', 'src/lib/articles.ts'],
		['@atmo-dev/kit/groups', 'src/lib/groups.ts'],
		['@atmo-dev/kit/plyr', 'src/lib/plyr.ts'],
		['@atmo-dev/kit/stickers', 'src/lib/stickers.ts'],
		['@atmo-dev/kit/streamplace', 'src/lib/streamplace.ts'],
		['@atmo-dev/kit/tangled', 'src/lib/tangled.ts'],
		['@atmo-dev/kit/logos', 'src/lib/logos.ts'],
		['@atmo-dev/kit/tiles', 'src/lib/tiles.ts'],
		['@atmo-dev/kit/watch', 'src/lib/watch.ts']
	] as const;
	const actual = catalog.flatMap((group) =>
		group.components.map((item) => ({ ...item, entry: group.entry }))
	);
	const expected = entries.flatMap(([entry, path]) =>
		[...read(path).matchAll(/export \{ default as (\w+) \} from '\.\/(.+\.svelte)';/g)].map(
			([, name, source]) => ({ name, source: `src/lib/${source}`, entry })
		)
	);
	// The main entry is canonical when events retains an alias of a core control.
	const canonical = expected.filter(
		(item, index) => expected.findIndex(({ name }) => name === item.name) === index
	);
	expect(actual.map(({ name }) => name).sort()).toEqual(canonical.map(({ name }) => name).sort());
	for (const item of canonical)
		expect(actual.find(({ name }) => name === item.name)).toMatchObject(item);
	for (const item of expected) {
		expect(actual.find(({ name }) => name === item.name)?.source).toBe(item.source);
		expect(existsSync(new URL(item.source, root))).toBe(true);
	}
});

it('has an individual visual example for every public component', () => {
	const names = demoGroups.flatMap((group) => group.names);
	expect(names.sort()).toEqual(
		catalog.flatMap((group) => group.components.map(({ name }) => name)).sort()
	);
	expect(new Set(names).size).toBe(names.length);
	for (const name of isolatedDemos) expect(names).toContain(name);
});

it('keeps the Markdown overview in sync and points groups to existing guides and examples', () => {
	const documented = [...read('docs/components.md').matchAll(/^\| `(\w+)`\s+\|/gm)].map(
		([, name]) => name
	);
	expect(documented.sort()).toEqual(
		catalog.flatMap((group) => group.components.map(({ name }) => name)).sort()
	);
	expect(new Set(catalog.map(({ id }) => id)).size).toBe(catalog.length);
	for (const group of catalog) {
		if (group.guide) expect(existsSync(new URL(`docs/${group.guide}`, root))).toBe(true);
		if (group.example)
			expect(
				existsSync(
					new URL(
						`src/routes${group.example.href === '/' ? '' : group.example.href}/+page.svelte`,
						root
					)
				)
			).toBe(true);
	}
});
