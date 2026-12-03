import { TileHostError, type TileHost } from '../lib/tiles/host.js';

/** A host that loads nothing: it records what was asked of it and fails with `code`. */
export function fakeHost(code = 'not-found') {
	const calls = { load: 0, begin: 0, end: 0, notice: 0 };
	let seen = false;
	const host: TileHost = {
		loadDomain: 'load.example.test',
		closeAfter: 3000,
		closeAfterHidden: 30000,
		scrollGuard: 'undo',
		async load() {
			calls.load++;
			throw new TileHostError(code);
		},
		begin: () => void calls.begin++,
		seen: () => {},
		end: () => void calls.end++,
		closing: () => {},
		settled: async () => {},
		running: 0,
		stopAll: async () => {},
		historyDirty: false,
		noticeSeen: () => seen,
		markNoticeSeen: () => {
			seen = true;
			calls.notice++;
		}
	};
	return { host, calls };
}

/** A host whose tile never finishes loading: it stays running, over the page when it opens so. */
export function pendingHost() {
	const fake = fakeHost();
	fake.host.load = () => {
		fake.calls.load++;
		return new Promise(() => {});
	};
	return fake;
}
