import type { Tile } from '@dasl/tile-loader';
import type { TileHost, TileToolkit } from '#lib/tiles/host.js';
import type { TilePointer } from '#lib/tiles/pointer.js';
import { TileRuns } from '#lib/tiles/runs.js';
import type { TileSizing } from '#lib/tiles/sizing.js';

/**
 * A tile host for the kit's own browser tests: no loading server and no network. Its "tile"
 * is a local page in nested sandboxed frames, which can do to its host what a real tile can
 * (add history entries, scroll the page). The player's own code runs as it is.
 */
export function fixtureTileHost(
	options: {
		name?: string;
		sizing?: TileSizing;
		cid?: string;
		scrollGuard?: 'undo' | 'gate' | false;
		closeAfter?: number;
		/** The library's own focus guard, where the tests are about the keyboard. */
		guardFocus?: boolean;
	} = {}
): TileHost {
	const runs = new TileRuns<object>(2);
	const stops = new Map<object, (unwind: boolean) => Promise<void> | void>();

	class FixtureTile extends EventTarget {
		manifest = {
			name: options.name ?? 'Fixture tile',
			sizing: options.sizing ?? { height: 420 },
			resources: {}
		};
		cid = options.cid;
		url: string;
		#frame: HTMLIFrameElement | undefined;
		constructor(pointer: TilePointer) {
			super();
			this.url = pointer.uri;
		}
		renderContent(height = 300) {
			const frame = document.createElement('iframe');
			frame.sandbox.add('allow-scripts');
			frame.src = '/playground/tiles/frame.html?depth=2';
			frame.style.cssText = `display:block;width:100%;height:${height}px;border:none`;
			const ready = (event: MessageEvent) => {
				if (event.source !== frame.contentWindow || event.data !== 'ready') return;
				removeEventListener('message', ready);
				this.dispatchEvent(new Event('load'));
			};
			addEventListener('message', ready);
			// What the tile says up over a tiles protocol (`listen()` of tp-data), as the loader
			// hands it on: a `protocol` event.
			const up = (event: MessageEvent) => {
				if (!this.#frame) return removeEventListener('message', up);
				const action = event.data?.action;
				if (event.source !== frame.contentWindow || typeof action !== 'string') return;
				const [, protocol, kind] = /^tiles-protocol-up-([^-]+)-(.+)$/.exec(action) ?? [];
				if (!protocol) return;
				const said = { protocol, kind, payload: event.data.payload };
				this.dispatchEvent(Object.assign(new Event('protocol'), said));
			};
			addEventListener('message', up);
			this.#frame = frame;
			return frame;
		}
		async close() {
			this.#frame?.remove();
			this.#frame = undefined;
			this.dispatchEvent(new Event('close'));
			return true;
		}
		sendProtocol(protocol: string, kind: string, payload?: unknown) {
			if (!this.#frame) throw new Error('The tile is not rendered yet.');
			const message = { action: `tiles-protocol-down-${protocol}-${kind}`, payload };
			this.#frame.contentWindow?.postMessage(message, '*');
		}
		post() {}
		// Where the guard hears the dock from: a fixture has none, and nothing answers.
		getLoadSource() {
			return 'https://dock.fixture.invalid/';
		}
	}

	return {
		loadDomain: 'fixture.invalid',
		closeAfter: options.closeAfter ?? 3000,
		closeAfterHidden: 30_000,
		scrollGuard: options.scrollGuard ?? 'undo',
		async load(pointer) {
			const guard = await import('@dasl/tile-loader/guard');
			const kit: TileToolkit = {
				// Sizes the frame as the library would at the start, and follows the limits.
				tileSize: (_tile, frame, { limits } = {}) => {
					const fit = (l = limits) => {
						const wanted = options.sizing?.height ?? 420;
						const height = Math.max(l?.minHeight ?? 0, Math.min(wanted, l?.maxHeight ?? wanted));
						frame.style.height = `${height}px`;
					};
					fit();
					return {
						size: { width: 0, height: 0 },
						limits: {},
						setLimits: (next) => fit(next),
						request: () => ({ width: 0, height: 0 }),
						stop() {}
					};
				},
				tileLinks: () => ({ stop() {} }),
				linkPrompt: () => () => false,
				guardFocus: options.guardFocus ? guard.guardFocus : () => ({ stop() {}, focus() {} }),
				// The library's own, on the fixture's frame.
				// The library's own, with each move and its verdict kept for the tests to read.
				guardScroll: (tile, frame, given = {}) =>
					guard.guardScroll(tile, frame, {
						...given,
						onMove: (move) => {
							const log = ((window as unknown as { tileMoves?: unknown[] }).tileMoves ??= []);
							log.push({ ...move, from: Math.round(move.from), to: Math.round(move.to) });
						}
					}),
				engage: guard.engage,
				refusable: []
			};
			return { tile: new FixtureTile(pointer) as unknown as Tile, kit };
		},
		begin(key, stop) {
			for (const other of runs.start(key)) {
				void stops.get(other)?.(true);
				stops.delete(other);
			}
			stops.set(key, stop);
		},
		seen: (key, visible) => runs.seen(key, visible),
		end(key) {
			runs.end(key);
			stops.delete(key);
		},
		closing() {},
		async settled() {},
		get running() {
			return runs.size;
		},
		async stopAll({ unwind = false } = {}) {
			await Promise.all([...stops.values()].map((stop) => stop(unwind)));
		},
		historyDirty: false
	};
}
