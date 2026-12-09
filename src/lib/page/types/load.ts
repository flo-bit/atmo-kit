/**
 * Types of `page-load`'s options that R4a/R4b need before the entry exists. `page-load` re-exports
 * them when it lands.
 */
import type { PageNode } from './records.js';
import type { Dep, DepStatus, SourceReader } from './sources.js';

/**
 * An app's loader for nodes whose data can't be read through sources yet (Blento's old loaders:
 * `upcomingRsvps`, `sembleCollection`, `grain-gallery`, `friends`; spec §3.2). Each goes away once
 * its type has a source.
 *
 * Decision (E1 follow-up): an escape hatch in `page-load`'s options, not in `CardType`, so card
 * types stay sources-only (clock-only `ctx.deps`) and the kit's per-type throwing-`fetch` test
 * keeps meaning what it says. The loader reads however the app reads (D1, its own cache) and
 * returns its reads as coarse deps, which `page-load` records with the render's.
 */
export interface NodeLoader {
	/** For logs and the recorded-deps snapshot: `'upcomingRsvps'`. */
	id: string;
	/** Whether this loader reads this node. Checked before the card type's own `load`, which then does not run. */
	match(node: PageNode): boolean;
	/** Must return JSON data, like `CardType.load`. Throwing counts as unavailable data. */
	load(
		node: PageNode,
		ctx: {
			/** The site owner. */
			did: string;
			/** The render's time, ISO 8601. */
			now: string;
			/** The render's sources, for whatever the loader can already read through them. */
			sources: SourceReader;
		}
	): Promise<{
		data: unknown;
		/** Everything read outside `sources`, as coarse as needed (today's `oldLoaderDeps`). */
		deps: { dep: Dep; status: DepStatus }[];
	}>;
}

/** Options of `loadPage` the shared types already need. R4b adds the rest (`did`, `path`, …). */
export interface LoadPageOptions {
	/** Loaders for app-only node data, tried in order. Absent: none. */
	loaders?: readonly NodeLoader[];
}
