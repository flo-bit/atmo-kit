import { SvelteMap } from 'svelte/reactivity';
import { getStar } from './api.js';
import { starRepo, unstarRepo } from './star.js';
import type { RecordWriter } from './types.js';

/** What a page knows about one viewer's star on one repository. */
export type StarState = {
	/** The star's URI; `''` while it is written; null when there is none; undefined: not known. */
	uri?: string | null;
	/** Looking it up, or writing. */
	busy: boolean;
	/** Stars given (1) or taken back (-1) on this page, for the count. */
	added: number;
	/** What the last click could not do. */
	failed?: 'star' | 'unstar';
};

// One stable writer per sign-in. A late lookup or rollback can only affect its own
// writer, even if the viewer signs back in with the same DID.
const sessions = new WeakMap<RecordWriter, SvelteMap<string, StarState>>();
export function starsFor(write: RecordWriter) {
	let stars = sessions.get(write);
	if (!stars) sessions.set(write, (stars = new SvelteMap<string, StarState>()));
	return stars;
}
const keyOf = (viewer: string, repo: string) => `${viewer} ${repo}`;

export function starState(
	stars: SvelteMap<string, StarState>,
	viewer: string,
	repo: string
): StarState {
	return stars.get(keyOf(viewer, repo)) ?? { busy: false, added: 0 };
}

/** Looks up the viewer's star once; a failure leaves it unknown. */
export async function lookUpStar(
	write: RecordWriter,
	viewer: string,
	repo: string,
	read?: typeof fetch
) {
	const stars = starsFor(write);
	const key = keyOf(viewer, repo);
	if (stars.has(key)) return;
	stars.set(key, { busy: true, added: 0 });
	try {
		stars.set(key, { uri: await getStar(viewer, repo, { fetch: read }), busy: false, added: 0 });
	} catch {
		stars.set(key, { busy: false, added: 0 });
	}
}

/**
 * Stars or takes back the star, showing it at once and taking it back when the write fails.
 * When the star is not known, it is looked up first: a repository is never starred twice.
 */
export async function toggleStar(
	write: RecordWriter,
	viewer: string,
	repo: string,
	read?: typeof fetch
) {
	const stars = starsFor(write);
	const state = starState(stars, viewer, repo);
	if (state.busy) return;
	const key = keyOf(viewer, repo);
	const update = (change: Partial<StarState>) =>
		stars.set(key, { ...(stars.get(key) ?? state), ...change });
	let before = state.uri;
	update({ busy: true, failed: undefined });
	if (before === undefined) {
		try {
			before = await getStar(viewer, repo, { fetch: read });
		} catch {
			update({ busy: false, failed: 'star' });
			return;
		}
		// Given before: the click asked for a star, and there is one.
		if (before) {
			update({ uri: before, busy: false });
			return;
		}
	}
	const { added } = state;
	update({ uri: before ? null : '', added: added + (before ? -1 : 1) });
	try {
		const uri = before
			? (await unstarRepo(write, before, repo), null)
			: await starRepo(write, repo);
		update({ uri, busy: false });
	} catch {
		update({
			uri: before,
			added,
			busy: false,
			failed: before ? 'unstar' : 'star'
		});
	}
}
