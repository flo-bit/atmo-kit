/**
 * What card types and the host see of `page-sources`.
 *
 * Decision (E1): structural stand-ins until T3-kit moves `@blento/sources` in. T3 then re-exports
 * its own `ResolveContext`, `Dep`, `DepRecorder`, `SourceResult` and `NodeData` under these names;
 * they are supersets of what is declared here, so code written against these keeps compiling.
 */
import type { PageNode, Typed } from './records.js';

/** What a render read (page-cache §2): records, backlinks, external APIs, or a point in time. */
export type Dep =
	| { kind: 'records'; did: string; collection: string; rkey?: string }
	| { kind: 'backlinks'; subject: string; source: string }
	| { kind: 'external'; origin: string; method: string }
	| { kind: 'clock'; at: string };

/** `unavailable`: the read failed now; a render with it must not replace one where it was `ok`. */
export type DepStatus = 'ok' | 'unavailable';

export interface DepRecorder {
	add(dep: Dep, status: DepStatus): void;
}

export interface Diagnostic {
	code: string;
	message: string;
	endpoint?: string;
}

export type SourceResult<T = unknown> =
	| {
			status: 'ok' | 'partial';
			data: T;
			/** Method NSID of a query, collection NSID of records. */
			type: string;
			/** False: `data` is unchecked JSON from a service this kit has no lexicon for. */
			validated: boolean;
			diagnostics: Diagnostic[];
	  }
	| { status: 'unavailable'; data?: undefined; diagnostics: Diagnostic[] };

/** Everything one node needs from the network (`resolveNode`). */
export interface NodeData {
	inputs: Record<string, SourceResult>;
	generated?: {
		status: 'ok' | 'partial' | 'unavailable';
		items: unknown[];
		diagnostics: Diagnostic[];
	};
	record?: SourceResult;
}

/**
 * The configuration of one render's reads. The host builds it (`host.sources()`); it decides
 * cache, origins, budget, PLC and handle resolver.
 */
export interface ResolveContext {
	/** DID of the repository that holds the page. */
	ownerDid: string;
	routeParams?: Readonly<Record<string, string>>;
	/**
	 * Origins `#endpoint` queries and `fetchJson` may call. Fail closed (spec §2.3): absent means
	 * none. `page-sources` exports `DEFAULT_ALLOWED_ORIGINS`.
	 */
	allowedOrigins?: readonly string[];
	/** Gets every dependency read through this context. Absent: nothing is recorded. */
	deps?: DepRecorder;
	fetch?: typeof fetch;
	signal?: AbortSignal;
	now?: () => Date;
	/** Default true for renders: lists keep past events; views filter by the time shown. */
	keepPast?: boolean;
}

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
	resolveSource(
		source: Typed,
		opts?: { cursor?: string; endpoint?: string; maxAge?: number }
	): Promise<SourceResult>;
	/**
	 * A plain JSON XRPC call: `GET <origin>/xrpc/<method>?<params>`. Refused (`denied`) unless
	 * `origin` is in `allowedOrigins`; budgeted, cached, recorded as `external(origin, method)`.
	 */
	fetchJson<T = unknown>(
		origin: string,
		method: string,
		params?: Record<string, string | number | boolean | readonly string[] | undefined>
	): Promise<SourceResult<T>>;
}
