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

// Shared by every Star button on the page, so that two cards for one repository agree, and a
// card shown again does not star a second time before Tangled has seen the first.
const stars = new SvelteMap<string, StarState>();
const keyOf = (viewer: string, repo: string) => `${viewer} ${repo}`;

export function starState(viewer: string, repo: string): StarState {
	return stars.get(keyOf(viewer, repo)) ?? { busy: false, added: 0 };
}

const update = (viewer: string, repo: string, change: Partial<StarState>) =>
	stars.set(keyOf(viewer, repo), { ...starState(viewer, repo), ...change });

/** Looks up the viewer's star once; a failure leaves it unknown. */
export async function lookUpStar(viewer: string, repo: string, read?: typeof fetch) {
	if (stars.has(keyOf(viewer, repo))) return;
	update(viewer, repo, { busy: true });
	try {
		update(viewer, repo, { uri: await getStar(viewer, repo, { fetch: read }), busy: false });
	} catch {
		update(viewer, repo, { busy: false });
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
	const state = starState(viewer, repo);
	if (state.busy) return;
	let before = state.uri;
	update(viewer, repo, { busy: true, failed: undefined });
	if (before === undefined) {
		try {
			before = await getStar(viewer, repo, { fetch: read });
		} catch {
			update(viewer, repo, { busy: false, failed: 'star' });
			return;
		}
		// Given before: the click asked for a star, and there is one.
		if (before) return update(viewer, repo, { uri: before, busy: false });
	}
	const { added } = state;
	update(viewer, repo, { uri: before ? null : '', added: added + (before ? -1 : 1) });
	try {
		const uri = before
			? (await unstarRepo(write, before, repo), null)
			: await starRepo(write, repo);
		update(viewer, repo, { uri, busy: false });
	} catch {
		update(viewer, repo, {
			uri: before,
			added,
			busy: false,
			failed: before ? 'unstar' : 'star'
		});
	}
}
