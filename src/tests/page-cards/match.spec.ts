/** `page-cards/match`: the render-only reading agrees with the full card kinds. */
import { describe, expect, it } from 'vitest';
import { CARD_KINDS } from '../../lib/page/cards/pure/kinds.js';
import { KIND_LEVELS, matchCard } from '../../lib/page/cards/pure/match.js';
import { matchCoreCard } from '../../lib/page/cards/pure/cards.js';

describe('KIND_LEVELS', () => {
	it('has every card kind with its card type and level', () => {
		expect(KIND_LEVELS).toEqual(
			Object.fromEntries(
				[...CARD_KINDS.values()].map((kind) => [kind.kind, [kind.cardType, kind.level]])
			)
		);
	});

	it('matchCard gives the same kind and level as matchCoreCard', () => {
		const nodes = [
			{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } },
			{
				id: 'b',
				kind: 'leaf',
				content: { $type: 'page.atmo.content#link', uri: 'https://a.example/' },
				presentation: { $type: 'page.atmo.presentation#button' }
			},
			{ id: 'c', kind: 'leaf', content: { $type: 'com.example.widget' } }
		];
		for (const node of nodes) {
			const full = matchCoreCard(node as never);
			const lite = matchCard(node);
			expect(lite?.kind).toBe(full?.type);
			if (full) expect(lite?.level).toBe(full.level);
		}
	});
});
