import type { ProtocolEvent, Tile } from '@dasl/tile-loader';
import type { InMemoryMasl } from '@dasl/tile-lexicon';
import { attachPreviewContext, type TileAtproto } from './atproto.js';
import { checkTileNetwork } from './network.js';
import { tileSupport } from './support.js';
import { declareOwnScrolling } from './own-scroll.js';

export type TilePreviewOptions = {
	/** Trusted DASL loading server, never supplied by the folder. */
	loadDomain: string;
	name: string;
	files: readonly { url: string; type: string; bytes: Uint8Array }[];
	scopes: readonly string[];
	/** Sanitized event presentation only. Obtain consent before sharing private data. */
	atproto: TileAtproto;
	signal: AbortSignal;
	/** Public events only. The first reply is untrusted. */
	dataRequest?: { payload: unknown; onPayload: (payload: unknown) => void };
	onerror: (error: unknown) => void;
};

function manifest({ name, files, scopes }: TilePreviewOptions) {
	const resources: InMemoryMasl['resources'] = {};
	for (const { url, type, bytes } of files) {
		if (
			(url !== '/' && !/^\/[\w-](?:[\w.-]|%20)*(?:\/[\w-](?:[\w.-]|%20)*)*$/.test(url)) ||
			Object.hasOwn(resources, url) ||
			!/^[\w-]+\/[\w.+-]+$/.test(type) ||
			!(bytes instanceof Uint8Array)
		)
			throw new Error('Invalid preview resource');
		resources[url] = { src: new Uint8Array(bytes), 'content-type': type };
	}
	if (resources['/']?.['content-type'] !== 'text/html') throw new Error('Missing preview document');
	return { name, resources, protocols: { atproto: { scopes: [...scopes] } } };
}

/** Mount a validated folder on a fresh DASL origin. Abort on any change of folder or context. */
export async function mountTilePreview(
	container: HTMLElement,
	options: TilePreviewOptions
): Promise<() => void> {
	const { signal, loadDomain, atproto, dataRequest, onerror } = options;
	signal.throwIfAborted();
	if (!tileSupport().supported || !('inert' in HTMLElement.prototype))
		throw new Error('Unsupported browser');
	await checkTileNetwork(loadDomain, 'standard');
	const [core, memory, guard] = await Promise.all([
		import('@dasl/tile-loader'),
		import('@dasl/tile-loader/memory'),
		import('@dasl/tile-loader/guard')
	]);
	signal.throwIfAborted();
	const loader = new memory.MemoryTileLoader();
	loader.addTile('preview', manifest(options));
	const ship = new core.TileMothership({ loadDomain, startDeadline: 10000 });
	const events = new AbortController();
	const listener = { signal: events.signal };
	let tile: Tile | undefined;
	let frame: HTMLIFrameElement | undefined;
	function dispose() {
		if (events.signal.aborted) return;
		events.abort();
		frame?.remove();
		// The loader performs a bounded origin wipe even after the dock is detached.
		if (tile)
			void tile
				.close()
				.catch(() => false)
				.finally(() => ship.destroy());
		else ship.destroy();
	}
	function fail() {
		if (events.signal.aborted || signal.aborted) return;
		dispose();
		onerror(new Error('Preview failed'));
	}
	try {
		ship.init();
		ship.addLoader(loader);
		const loaded = await ship.loadTile('memory://preview');
		if (!loaded) throw new Error('Invalid preview');
		tile = loaded;
		signal.throwIfAborted();
		signal.addEventListener('abort', dispose, listener);
		window.addEventListener('pagehide', dispose, listener);
		attachPreviewContext(tile, atproto, events.signal, fail, !!dataRequest);
		tile.addEventListener('error', fail, listener);
		tile.addEventListener('stopped', fail, listener);
		if (dataRequest) {
			let sent = false,
				received = false;
			const deadline = setTimeout(fail, 20000);
			events.signal.addEventListener('abort', () => clearTimeout(deadline));
			tile.addEventListener(
				'protocol',
				(event) => {
					const { protocol, kind, payload } = event as ProtocolEvent;
					if (protocol !== 'data' || received || events.signal.aborted) return;
					try {
						if (kind === 'ready' && !sent) {
							sent = true;
							loaded.sendProtocol('data', 'payload', dataRequest.payload);
						} else if (kind === 'payload' && sent) {
							received = true;
							clearTimeout(deadline);
							void Promise.resolve(dataRequest.onPayload(payload)).catch(fail);
						}
					} catch {
						fail();
					}
				},
				listener
			);
		}
		frame = tile.renderContent(300, {
			refuse: core.REFUSABLE,
			credentialless: true,
			sandbox: 'allow-scripts allow-same-origin'
		});
		frame.referrerPolicy = 'no-referrer';
		frame.inert = true;
		frame.style.width = frame.style.height = '100%';
		container.append(frame);
		const focus = guard.guardFocus(tile, frame, { tabOrder: 'out', pick: false });
		events.signal.addEventListener('abort', () => focus.stop());
		const scroll = guard.guardScroll(tile, frame, { engaged: () => false, undo: true });
		const undeclare = declareOwnScrolling(scroll);
		events.signal.addEventListener('abort', () => {
			undeclare();
			scroll.stop();
		});
		return dispose;
	} catch (error) {
		dispose();
		throw error;
	}
}
