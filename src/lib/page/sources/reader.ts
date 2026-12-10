/**
 * `sourceReader`: what a card type gets as `ctx.sources` (spec §3.2). Functions bound to one
 * render's context, so a card cannot swap the recorder, the origins or `fetch`.
 */
import type { SourceReader } from '../types/sources.js';
import { resolveNode } from './bindings.js';
import { fetchJson, resolveSource } from './resolve.js';
import type { ResolveContext } from './types.js';

export function sourceReader(ctx: ResolveContext): SourceReader {
	const context = Object.freeze({
		ownerDid: ctx.ownerDid,
		...(ctx.routeParams ? { routeParams: Object.freeze({ ...ctx.routeParams }) } : {})
	});
	return Object.freeze({
		context,
		resolveNode: (node) => resolveNode(node, ctx),
		resolveSource: (source, options) => resolveSource(source as unknown, ctx, options),
		fetchJson: (origin, method, params) => fetchJson(ctx, origin, method, params)
	} satisfies SourceReader);
}
