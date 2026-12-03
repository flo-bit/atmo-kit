import type { TileVerdict } from '../lib/tiles/link-embed.js';

/**
 * Moderation by account as an app keeps it: reactive state that a `verdict` reads, so that a
 * card follows it when a lookup finishes. Missing means not known yet.
 */
export function moderationState(initial: Record<string, TileVerdict> = {}) {
	const state = $state<Record<string, TileVerdict | undefined>>({ ...initial });
	return state;
}
