import { untrack } from 'svelte';
import type { LinkEmbedProps } from '../../embeds/types.js';
import { readTangledLink } from '../api.js';
import type { TangledLinkEmbedRef } from '../link-embeds.js';
import type { TangledLink } from '../links.js';

/**
 * What a link embed shows: its `data` when that was loaded ahead, else what it reads when
 * mounted. Undefined while loading; null when there is nothing to show or the read failed, so
 * the embed shows its link.
 */
export function loaded<K extends TangledLink['kind'], Data>(
	props: () => LinkEmbedProps<TangledLinkEmbedRef<K>, Data>
): { readonly value: Data | null | undefined } {
	let found = $state.raw<{ url: string; value: Data | null }>();
	$effect(() => {
		const { url, ref, data } = props();
		if (data !== undefined || untrack(() => found?.url === url)) return;
		const controller = new AbortController();
		readTangledLink(ref.link, { fetch: ref.options.fetch, signal: controller.signal }).then(
			(value) => {
				if (!controller.signal.aborted) found = { url, value: (value as Data) ?? null };
			},
			() => {
				if (!controller.signal.aborted) found = { url, value: null };
			}
		);
		return () => controller.abort();
	});
	return {
		get value() {
			const { url, data } = props();
			return data !== undefined ? data : found?.url === url ? found.value : undefined;
		}
	};
}
