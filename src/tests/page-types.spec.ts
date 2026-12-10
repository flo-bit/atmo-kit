/**
 * Type-level checks of the shared page.atmo types (E1), against the types generated from the
 * lexicons (T2). Checked by `pnpm check`; the runtime part only makes sure the fakes are
 * well-formed.
 */
import { describe, expect, expectTypeOf, it } from 'vitest';
import { fallback, type lexicons } from '../lib/page/index.js';
import type {
	AnyCardType,
	CardLoadContext,
	CardRegistry,
	CardType,
	NodePatch,
	PageDocument,
	PageHost,
	ImageHooks,
	LoadPageOptions,
	NodeLoader,
	PageNode,
	PageRecordValue,
	SaveResult,
	SettingsField,
	SiteRecord
} from '../lib/page/index.js';
import type {
	CommandCall,
	CommandOutcome,
	Commands,
	PageEditor,
	PureCardType,
	Selection
} from '../lib/page/editor/core/index.js';

type LinkSettings = { href: string; title?: string; showImage: boolean };

const LINK = 'page.atmo.content#link';

/** A sample card type: a link, matched by content type, loading nothing. */
const linkCard: CardType<LinkSettings> = {
	type: 'link',
	level: 'content',
	match: (node) => node.content?.$type === LINK,
	view: async () => ({ default: (() => {}) as never }),
	read(node) {
		const content = (node.content ?? {}) as { uri?: string; title?: string };
		return { href: content.uri ?? '', title: content.title, showImage: !!node.presentation };
	},
	write(settings) {
		if (!/^https?:\/\//.test(settings.href)) return { error: 'Enter a web address.' };
		return {
			content: { $type: LINK, uri: settings.href, title: settings.title } as PageNode['content'],
			presentation: settings.showImage ? { $type: 'page.atmo.presentation#image' } : undefined,
			fallback: fallback(settings.title ?? settings.href, settings.href)
		};
	},
	fields: [
		{ key: 'href', kind: 'url', label: 'Link' },
		{ key: 'title', kind: 'text', label: 'Title' },
		{ key: 'showImage', kind: 'toggle', label: 'Show image' }
	],
	create: {
		blank: () => ({ href: '', showImage: true }),
		fromUrl: (url) => (url.protocol === 'https:' ? { href: url.href, showImage: true } : null)
	},
	size: { default: { width: 4, height: 2 }, min: { width: 2, height: 1 } },
	csp: { img: ['https://cdn.bsky.app'] },
	meta: { name: 'Link', icon: '<svg/>', group: 'basic' }
};

/** A card type with `load`, reading only through `ctx.sources`. */
const latestPost: CardType<{ handle: string }, { text: string } | null> = {
	type: 'latest-post',
	level: 'look',
	match: (node) => node.content?.$type === 'page.atmo.content#view',
	async load(node, ctx) {
		const data = await ctx.sources.resolveNode(node);
		const result = Object.values(data.inputs)[0];
		ctx.deps.add({ kind: 'clock', at: ctx.now });
		return result?.status === 'unavailable' ? null : { text: String(result?.data) };
	},
	view: async () => ({ default: (() => {}) as never }),
	read: () => ({ handle: '' }),
	write: () => ({}),
	needs: ['giphy'],
	meta: { name: 'Latest post', icon: '<svg/>' }
};

const registry: CardRegistry = {
	types: [linkCard, latestPost],
	match: () => ({ type: null, level: 'cell' }),
	byType: (type) => registry.types.find((t) => t.type === type),
	offered: () => [linkCard],
	fromUrl: () => null,
	fromFile: () => null,
	csp: () => ({ frame: [], img: ['https://cdn.bsky.app'], media: [], connect: [] }),
	offer: () => registry
};

/** A minimal host: reads only, every optional member left out. */
const host: PageHost = {
	repo: {
		getRecord: async () => null,
		listRecords: async () => []
	},
	viewer: null,
	images: { blobUrl: (did, blob) => `https://cdn.example/${did}/${blob.ref.$link}` },
	sources: ({ did, deps }) => ({ ownerDid: did, deps, allowedOrigins: [] }),
	cards: registry,
	links: { siteBase: ({ handle }) => `/sites/${handle}`, profile: (did) => `/profile/${did}` }
};

describe('page.atmo shared types', () => {
	it('accepts a minimal host and a sample card type', () => {
		expect(host.cards.types.map((t) => t.type)).toEqual(['link', 'latest-post']);
		expect(
			linkCard.write({ href: 'nope', showImage: false }, { did: 'd', page: 'p', node: 'n' })
		).toEqual({
			error: 'Enter a web address.'
		});
	});

	it('types the host', () => {
		expectTypeOf(host.repo.putRecord).toEqualTypeOf<
			| ((opts: {
					repo: string;
					collection: string;
					rkey: string;
					record: Record<string, unknown>;
					swapRecord: string | null;
			  }) => Promise<{ uri: string; cid: string }>)
			| undefined
		>();
		expectTypeOf<Parameters<NonNullable<PageHost['repo']['deleteRecord']>>[0]>().toHaveProperty(
			'repo'
		);
		expectTypeOf<Parameters<NonNullable<PageHost['repo']['uploadBlob']>>[0]>().toHaveProperty(
			'repo'
		);
		expectTypeOf<
			NonNullable<PageHost['legacy']>['migrate']
		>().returns.resolves.toEqualTypeOf<PageDocument>();
		expectTypeOf<NonNullable<PageHost['afterSave']>>().parameter(0).toEqualTypeOf<SaveResult>();
		expectTypeOf<NonNullable<PageHost['services']>>().toHaveProperty('giphy');
		expectTypeOf<NonNullable<PageHost['features']>>().toHaveProperty('live');

		const put = {} as NonNullable<PageHost['repo']['putRecord']>;
		// @ts-expect-error swapRecord is required on putRecord
		const noSwap = () => put({ repo: 'did:plc:a', collection: 'c', rkey: 'k', record: {} });
		// @ts-expect-error repo is required on every write
		const noRepo = () => put({ collection: 'c', rkey: 'k', record: {}, swapRecord: null });
		void noSwap;
		void noRepo;
		expect(host.sources({ did: 'did:plc:a' }).allowedOrigins).toEqual([]);
	});

	it('types card types', () => {
		expectTypeOf(linkCard).toExtend<AnyCardType>();
		expectTypeOf(latestPost).toExtend<AnyCardType>();
		expectTypeOf<ReturnType<typeof linkCard.write>>().toEqualTypeOf<
			NodePatch | { error: string }
		>();
		expectTypeOf<SettingsField<LinkSettings>['key']>().toEqualTypeOf<
			'href' | 'title' | 'showImage'
		>();
		expectTypeOf<CardLoadContext>().not.toHaveProperty('fetch');

		// @ts-expect-error settings fields name keys of the settings
		const bad: SettingsField<LinkSettings> = { key: 'nope', kind: 'text', label: 'x' };
		void bad;
		const ctx = {} as CardLoadContext;
		// @ts-expect-error only clock deps may be added by hand
		const handRecorded = () => ctx.deps.add({ kind: 'records', did: 'd', collection: 'c' });
		void handRecorded;
		expect(linkCard.create?.fromUrl?.(new URL('https://example.com'))).toEqual({
			href: 'https://example.com/',
			showImage: true
		});
	});

	it('types commands and selection', () => {
		expectTypeOf<Commands['removeNode']>().toEqualTypeOf<{ page: string; node: string }>();
		expectTypeOf<Extract<CommandCall, { name: 'setHome' }>['args']>().toEqualTypeOf<{
			rkey: string;
		}>();
		expectTypeOf<PageEditor['run']>().returns.toEqualTypeOf<CommandOutcome>();
		expectTypeOf<Selection['nodes']>().toEqualTypeOf<string[]>();

		const editor = {} as PageEditor;
		// @ts-expect-error arguments are checked per command
		const run = () => editor.run('setHome', { page: 'x' });
		void run;
		const call: CommandCall = { name: 'removeNode', args: { page: 'p', node: 'n' } };
		expect(call.name).toBe('removeNode');

		// The inverses of removePage and setCell.
		const undoRemove: CommandCall[] = [
			{ name: 'restorePage', args: { rkey: 'r', page: {} as never, cid: 'bafy', index: 0 } },
			{
				name: 'setCells',
				args: { page: 'p', arrangement: 'wide', cells: [{ node: 'n', cell: null }] }
			}
		];
		expect(undoRemove).toHaveLength(2);
	});

	it('types the follow-ups: pure halves, image hooks, old loaders', () => {
		// A pure half needs no view; a full card type is a pure half.
		const pure: PureCardType<LinkSettings> = {
			type: linkCard.type,
			level: linkCard.level,
			match: linkCard.match,
			read: linkCard.read,
			write: linkCard.write,
			meta: linkCard.meta
		};
		expectTypeOf(linkCard).toExtend<PureCardType<LinkSettings>>();
		expectTypeOf(pure).not.toHaveProperty('view');

		const hooks: ImageHooks = {
			blobUrl: () => '',
			copyOwnBlob: async () => ({ refused: 'unsafe' }),
			prepare: async (image) => ({ bytes: image })
		};
		// @ts-expect-error refusal reasons are a closed set
		const badRefusal: ImageHooks['copyOwnBlob'] = async () => ({ refused: 'nope' });
		void badRefusal;

		const loader: NodeLoader = {
			id: 'upcomingRsvps',
			match: (node) => node.content?.$type === 'page.atmo.content#view',
			load: async (_node, ctx) => ({
				data: [],
				deps: [
					{
						dep: { kind: 'records', did: ctx.did, collection: 'community.lexicon.calendar.rsvp' },
						status: 'ok'
					}
				]
			})
		};
		const options: LoadPageOptions = { loaders: [loader] };
		expect(options.loaders?.[0].id).toBe('upcomingRsvps');
		expect(typeof hooks.prepare).toBe('function');
	});

	it('uses the generated record types', () => {
		expectTypeOf<PageNode>().toEqualTypeOf<lexicons.PageAtmoDefs.Node>();
		expectTypeOf<SiteRecord>().toEqualTypeOf<lexicons.PageAtmoSite.Main>();
		expectTypeOf<PageRecordValue>().toEqualTypeOf<lexicons.PageAtmoPage.Main>();
		// `list` is a known starting option (spec §5.3); unknown ones stay valid.
		expectTypeOf<'list'>().toExtend<NonNullable<PageRecordValue['preset']>>();
		const page: PageRecordValue = {
			$type: 'page.atmo.page',
			site: 'at://did:plc:alice/page.atmo.site/self',
			preset: 'list',
			sections: [
				{
					id: 'a',
					kind: 'leaf',
					content: { $type: 'page.atmo.content#text', text: 'Hello' },
					style: { color: { r: 1, g: 2, b: 3 } }
				}
			]
		};
		// Known content types are checked strictly.
		const bad: PageNode = {
			id: 'b',
			kind: 'leaf',
			// @ts-expect-error a link needs a URI with a scheme
			content: { $type: 'page.atmo.content#link', uri: 'no scheme' }
		};
		// @ts-expect-error the site is an AT URI
		const badSite: PageRecordValue = { $type: 'page.atmo.page', site: 'https://a.example' };
		void bad;
		void badSite;
		expect(page.sections).toHaveLength(1);
	});
});
