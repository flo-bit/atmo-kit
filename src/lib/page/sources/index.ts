/**
 * `@atmo-dev/kit/page-sources`: a stored `page.atmo` source declaration in, validated data out.
 * Runs wherever `fetch` does (Node, Cloudflare Workers, the browser). Moved from Blento's
 * `@blento/sources`, plus `fetchJson`, fail-closed origins and `DEFAULT_ALLOWED_ORIGINS`.
 */
export {
	fetchJson,
	resolveSource,
	resolveInputs,
	isMethod,
	isRecord,
	MAX_MAX_AGE,
	type JsonParams
} from './resolve.js';
export { sourceReader } from './reader.js';
export type { SourceReader } from '../types/sources.js';
export {
	GlobalFetchError,
	jsonResponse,
	replayFetch,
	withoutGlobalFetch,
	type Recorded
} from './testing.js';
export { resolveGenerated, resolveNode, atPath, nextEventChange } from './bindings.js';
export type { NodeData } from './bindings.js';
export { memoryCache } from './cache.js';
export {
	depKey,
	depRecorder,
	FRESHNESS,
	IDENTITY,
	isTransient,
	maxAgeOf,
	nextDue,
	statusOf
} from './deps.js';
export type { Dep, DepRecorder, DepStatus, Freshness, RecordedDep } from './deps.js';
export { LIKES, parseAtUri, REPLIES, RSVPS } from './record-deps.js';
export { kvCache, KV_MIN_TTL } from './kv.js';
export type { KvLike } from './kv.js';
export { cacheKey as requestCacheKey } from './net.js';
export {
	methods,
	collections,
	isKnownMethod,
	isKnownCollection,
	BSKY_APPVIEW,
	TOOLS_ATMO,
	ATMO_RSVP,
	STREAM_PLACE,
	DEFAULT_ALLOWED_ORIGINS
} from './contracts.js';
export type { KnownMethod, KnownCollection, Output, Params, RecordValue } from './contracts.js';
export type {
	AnySource,
	BoundItem,
	Budget,
	CacheEntry,
	DataOf,
	Diagnostic,
	DiagnosticCode,
	GeneratedChildren,
	GeneratedItems,
	Input,
	KnownRecord,
	KnownRecords,
	LatestRecordSource,
	Loaded,
	OwnerDidSource,
	QuerySource,
	RecordEntry,
	RecordList,
	RecordRefSource,
	RepoRecordsSource,
	ResolveContext,
	RouteRecordSource,
	SourceCache,
	SourceOptions,
	SourceResult,
	Unavailable
} from './types.js';
