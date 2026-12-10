/**
 * E3's gate: each core card type, created new with the settings Blento's `cards.test.ts` uses,
 * gives exactly the node and tasks Blento's editor gives today (recorded in
 * `fixtures/blento-created.json`), and opens again as itself with nothing left to write.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecord, type PageNode, type PageTask } from '../../lib/page/index.js';
import {
	applyCardEdit,
	coreCardForNew,
	coreCardTypes,
	matchCoreCard,
	newCardNode
} from '../../lib/page/editor/core/index.js';

interface Created {
	cardType: string;
	kind: string;
	settings: Record<string, unknown>;
	color?: string;
	id: string;
	page: string;
	node: PageNode;
	tasks: PageTask[];
}
const { created, meta } = JSON.parse(
	readFileSync(new URL('./fixtures/blento-created.json', import.meta.url), 'utf8')
) as { created: Created[]; meta: Record<string, { name?: string }> };
const did = 'did:plc:alice';
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

describe('core card types created new', () => {
	it('cover every card type Blento offers', () => {
		expect(created).toHaveLength(49);
		for (const entry of created)
			expect(coreCardForNew(entry.cardType, entry.settings)).toBeDefined();
	});

	it.each(created.map((entry) => [entry.cardType, entry] as const))(
		'%s: the same node and tasks as Blento’s editor, and opens again as itself',
		(_type, entry) => {
			const type = coreCardForNew(entry.cardType, entry.settings)!;
			expect(type.type).toBe(entry.kind);
			const made = newCardNode(type, entry.settings, {
				id: entry.id,
				page: entry.page,
				did,
				color: entry.color
			});
			if ('error' in made) throw new Error(made.error);
			expect(plain(made.node)).toEqual(entry.node);
			expect(plain(made.tasks)).toEqual(entry.tasks);

			// Opened again: the same type, and its settings write nothing new.
			const node = structuredClone(made.node);
			const again = matchCoreCard(node, { did, tasks: made.tasks });
			expect(again?.type).toBe(entry.kind);
			// `match` sees no tasks: a node whose reading depends on a pending upload (a picture from a
			// post) matches as itself through `matchCoreCard` with the tasks only.
			if (!made.tasks.length) expect(again!.match(node)).toBe(true);
			const settings = again!.read(node, { did, tasks: made.tasks });
			const before = JSON.stringify(node);
			const result = applyCardEdit(node, {
				type: again!,
				before: settings,
				after: settings,
				did,
				page: entry.page
			});
			expect('error' in result).toBe(false);
			expect(JSON.stringify(node)).toBe(before);
			expect(
				validateRecord({
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					sections: [node]
				})
			).toEqual([]);
		}
	);

	it('each type has Blento’s name and a size', () => {
		for (const entry of created) {
			const type = coreCardForNew(entry.cardType, entry.settings)!;
			if (meta[entry.cardType]?.name) expect(type.meta.name).toBe(meta[entry.cardType].name);
			expect(type.size?.default).toBeDefined();
		}
	});

	it('type names are unique', () => {
		const names = coreCardTypes.map((type) => type.type);
		expect(new Set(names).size).toBe(names.length);
	});
});
