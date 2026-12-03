import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import TilePlayer from '../lib/tiles/TilePlayer.svelte';
import { parseTilePointer } from '../lib/tiles/pointer.js';

const did = 'did:plc:izttpdp3l6vss5crelt5kcux';

it('renders the card on a server, with no window and no loader', () => {
	const { body } = render(TilePlayer, {
		props: {
			pointer: parseTilePointer(`at://${did}/ing.dasl.masl/demo`)!,
			title: 'Pong',
			description: 'A retro game',
			author: { did, handle: 'robin.example.com', href: '/profile/robin.example.com' }
		}
	});
	expect(body).toContain('Pong');
	expect(body).toContain('@robin.example.com');
	expect(body).not.toContain('<iframe');
});

it('renders the compact card on a server, without a dialog', () => {
	const { body } = render(TilePlayer, {
		props: {
			pointer: parseTilePointer(`at://${did}/ing.dasl.masl/demo`)!,
			title: 'Pong',
			author: { did, handle: 'robin.example.com' },
			compact: true
		}
	});
	expect(body).toContain('Pong');
	expect(body).toContain('Mini-app by @robin.example.com');
	expect(body).not.toContain('<dialog');
	expect(body).not.toContain('<iframe');
});
