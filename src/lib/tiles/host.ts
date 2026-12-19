import type { Tile, TileMothership } from '@dasl/tile-loader';
import type { TilePointer } from './pointer.js';
import { tileHistory } from './history.js';
import { TileRuns } from './runs.js';
import { checkTileNetwork, type TileNetwork } from './network.js';

/** DASL's public loading server, the loader's own default. */
export const DEFAULT_TILE_LOAD_DOMAIN = 'load.webtil.es';

export type TileHostOptions = {
	/**
	 * The loading server tiles run on: a host name, or a full origin when it is not https on
	 * 443. It serves the sandbox every tile runs in, so it is trusted with that.
	 */
	loadDomain?: string;
	/** Opt into a network policy for every load. Requires an explicit trusted loadDomain. */
	network?: TileNetwork;
	/** Trusted transport for AT resolution, records and blobs only on explicit `standard` hosts. */
	atFetch?: typeof fetch;
	/** Required for `none`: check independent network enforcement for this runtime and its frames. */
	verifyIsolation?: (origin: string) => Promise<boolean>;
	/** How many tiles run at once on the page. 2 unless given. */
	maxRunning?: number;
	/** How long a running tile may be scrolled out of view before it is stopped, in ms. 3000 unless given. */
	closeAfter?: number;
	/** How long a tile may stay running in a tab that is not shown, in ms. 30000 unless given. */
	closeAfterHidden?: number;
	/** How long a tile gets to start, in ms. 20000 unless given. */
	startDeadline?: number;
	/**
	 * What is done about a tile that scrolls the page (it can, by asking for something of its
	 * own to be brought into view). `'undo'`, the default: its moves are taken back, presses
	 * are kept off what an unexplained move slid under the pointer, and a tile that keeps
	 * pulling the page back against the user is stopped. `'gate'`: nothing is taken back, and
	 * only presses are kept off. `false`: nothing.
	 *
	 * While a tile runs, the page's own `scrollTo`, `scrollBy`, `scroll`, `scrollIntoView` and
	 * `focus` are wrapped so that the page's own scrolling is known for its own.
	 */
	scrollGuard?: 'undo' | 'gate' | false;
};

/** The parts of `@dasl/tile-loader` a player uses, loaded with the first tile. */
export type TileToolkit = {
	tileSize: typeof import('@dasl/tile-loader/size').tileSize;
	tileLinks: typeof import('@dasl/tile-loader/link').tileLinks;
	linkPrompt: typeof import('@dasl/tile-loader/link').linkPrompt;
	guardFocus: typeof import('@dasl/tile-loader/guard').guardFocus;
	guardScroll: typeof import('@dasl/tile-loader/guard').guardScroll;
	engage: typeof import('@dasl/tile-loader/guard').engage;
	/** The browser features a tile's frame can be refused. */
	refusable: readonly string[];
};

/** What every tile player on a page shares: the loader, and the count of running tiles. */
export type TileHost = {
	readonly loadDomain: string;
	readonly network?: TileNetwork;
	readonly closeAfter: number;
	readonly closeAfterHidden: number;
	readonly scrollGuard: 'undo' | 'gate' | false;
	/**
	 * Loads a tile's record with the library's own AT loader. `pinned` holds it to the CID the
	 * pointer carries: a record that changed since is refused (`record-changed`).
	 */
	load(
		pointer: TilePointer,
		options?: { pinned?: boolean }
	): Promise<{ tile: Tile; kit: TileToolkit }>;
	/**
	 * A tile is being started: the ones over the cap are stopped for it. `stop` is told
	 * whether to take back what its tile added to the history, and resolves when that is done.
	 */
	begin(key: object, stop: (unwind: boolean) => Promise<void> | void): void;
	seen(key: object, visible: boolean): void;
	end(key: object): void;
	/** A tile is being closed: its origin is being wiped. */
	closing(closed: Promise<unknown>): void;
	/** Resolves when the tiles being closed are, or after four seconds. */
	settled(): Promise<void>;
	/** How many tiles are running. */
	readonly running: number;
	/**
	 * Stops every running tile. Call it when the app navigates, so that nothing runs on under
	 * the next screen. The history is left alone then, since stepping through it would race
	 * the navigation; `{ unwind: true }` takes back what the tiles added to it, and resolves
	 * when the history is where it was before they started.
	 */
	stopAll(options?: { unwind?: boolean }): Promise<void>;
	/**
	 * Whether a running tile has added to the history, so that stopping it would step back.
	 * An app that wants the history clean before it navigates cancels the navigation,
	 * awaits `stopAll({ unwind: true })`, and navigates again.
	 */
	readonly historyDirty: boolean;
};

/** A failure with one of the loader's codes, where the loader gave none itself. */
export class TileHostError extends Error {
	constructor(public code: string) {
		super(code);
	}
}

export function createTileHost(options: TileHostOptions = {}): TileHost {
	const loadDomain = options.loadDomain || DEFAULT_TILE_LOAD_DOMAIN;
	const { network, atFetch, verifyIsolation, loadDomain: trustedDomain } = options;
	const runs = new TileRuns<object>(options.maxRunning ?? 2);
	const stops = new Map<object, (unwind: boolean) => Promise<void> | void>();
	let booting: Promise<{ mothership: TileMothership; kit: TileToolkit }> | undefined;
	const closings = new Set<Promise<unknown>>();

	// The loader is only fetched when someone first runs a tile.
	const boot = () =>
		(booting ??= (async () => {
			const [core, at, size, link, guard] = await Promise.all([
				import('@dasl/tile-loader'),
				import('@dasl/tile-loader/at'),
				import('@dasl/tile-loader/size'),
				import('@dasl/tile-loader/link'),
				import('@dasl/tile-loader/guard')
			]);
			const mothership = new core.TileMothership({
				loadDomain,
				startDeadline: options.startDeadline ?? 20_000
			});
			mothership.init();
			// Only replace transport. The AT loader still checks destinations, CIDs and budgets.
			const transport: typeof fetch | undefined =
				network === 'standard' && atFetch
					? (input, init) =>
							atFetch(input, {
								...init,
								credentials: 'omit',
								referrerPolicy: 'no-referrer',
								redirect: 'error'
							})
					: undefined;
			mothership.addLoader(new at.ATTileLoader({ fetch: transport }));
			return {
				mothership,
				kit: {
					tileSize: size.tileSize,
					tileLinks: link.tileLinks,
					linkPrompt: link.linkPrompt,
					guardFocus: guard.guardFocus,
					guardScroll: guard.guardScroll,
					engage: guard.engage,
					refusable: core.REFUSABLE
				}
			};
		})().catch((error) => {
			booting = undefined;
			throw error;
		}));

	return {
		loadDomain,
		network,
		closeAfter: options.closeAfter ?? 3000,
		closeAfterHidden: options.closeAfterHidden ?? 30_000,
		scrollGuard: options.scrollGuard ?? 'undo',
		async load(pointer, { pinned = true } = {}) {
			if (network !== undefined) {
				try {
					await checkTileNetwork(trustedDomain, network, verifyIsolation);
				} catch {
					throw new TileHostError('isolation');
				}
			}
			const { mothership, kit } = await boot();
			const tile = await mothership.loadTile(
				pointer.uri,
				pinned && pointer.cid ? { cid: pointer.cid } : {}
			);
			if (!tile) throw new TileHostError('record-invalid');
			// The account that was checked and is named is the one whose record this is.
			if (!tile.url.startsWith(`at://${pointer.did}/`)) throw new TileHostError('record-invalid');
			return { tile, kit };
		},
		begin(key, stop) {
			for (const other of runs.start(key)) {
				const end = stops.get(other);
				stops.delete(other);
				void end?.(true);
			}
			stops.set(key, stop);
		},
		seen: (key, visible) => runs.seen(key, visible),
		end(key) {
			runs.end(key);
			stops.delete(key);
		},
		closing(closed) {
			const done = closed.catch(() => {}).finally(() => closings.delete(done));
			closings.add(done);
		},
		async settled() {
			if (!closings.size) return;
			await Promise.race([
				Promise.all([...closings]),
				new Promise((resolve) => setTimeout(resolve, 4000))
			]);
		},
		get running() {
			return runs.size;
		},
		async stopAll({ unwind = false } = {}) {
			const stopped: (Promise<void> | void)[] = [];
			for (const [key, stop] of [...stops]) {
				runs.end(key);
				stops.delete(key);
				stopped.push(stop(unwind));
			}
			await Promise.all(stopped);
		},
		get historyDirty() {
			return runs.size > 0 && tileHistory().dirty;
		}
	};
}

let shared: TileHost | undefined;
/** The host players use when they are given none: DASL's public loading server and the defaults. */
export const defaultTileHost = () => (shared ??= createTileHost());
