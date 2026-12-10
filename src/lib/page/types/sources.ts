/**
 * What card types and the host see of `page-sources` (spec §3.2). The types are `page-sources`'
 * own (T3); E1's structural stand-ins are gone.
 */
import type { PageNode, Typed } from './records.js';
import type { NodeData } from '../sources/bindings.js';
import type { JsonParams } from '../sources/resolve.js';
import type { Diagnostic, ResolveContext, SourceOptions, SourceResult } from '../sources/types.js';

export type { Dep, DepRecorder, DepStatus } from '../sources/deps.js';
export type { NodeData, Diagnostic, ResolveContext, SourceResult };

/**
 * The only way a card type reads (spec §3.2): `page-load` binds these to the render's
 * `ResolveContext`, so every read is budgeted, cached and recorded.
 *
 * Decision (E1): card types get bound functions, not the `ResolveContext` itself, so a card
 * cannot swap the recorder, the origins or `fetch`. `context` is exposed read-only for the
 * owner DID and route parameters.
 */
export interface SourceReader {
	readonly context: Readonly<Pick<ResolveContext, 'ownerDid' | 'routeParams'>>;
	/** A node's inputs, generated children and record reference. */
	resolveNode(node: PageNode): Promise<NodeData>;
	/** One source declaration (`page.atmo.source#…` or a `recordRef`). */
	resolveSource(source: Typed, opts?: SourceOptions): Promise<SourceResult>;
	/**
	 * A plain JSON XRPC call: `GET <origin>/xrpc/<method>?<params>`. Refused (`denied`) unless
	 * `origin` is in `allowedOrigins`; budgeted, cached, recorded as `external(origin, method)`.
	 */
	fetchJson<T = unknown>(
		origin: string,
		method: string,
		params?: JsonParams
	): Promise<SourceResult<T>>;
}
