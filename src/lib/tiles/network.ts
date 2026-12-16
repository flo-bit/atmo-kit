import { tileSupport } from './support.js';

export type TileNetwork = 'restricted' | 'none';

/** A dedicated service profile is necessary, but is not proof of network isolation. */
export async function checkTileNetwork(
	loadDomain: string,
	network: TileNetwork,
	verifyIsolation?: (origin: string) => Promise<boolean>
): Promise<void> {
	const url = new URL(/^https?:\/\//.test(loadDomain) ? loadDomain : `https://${loadDomain}`);
	if (
		!url.hostname.startsWith('load.') ||
		url.protocol !== 'https:' ||
		url.origin === globalThis.location?.origin ||
		url.href !== `${url.origin}/` ||
		!tileSupport().contained ||
		typeof HTMLIFrameElement === 'undefined' ||
		!('credentialless' in HTMLIFrameElement.prototype) ||
		(network !== 'restricted' && network !== 'none') ||
		(network === 'none' && (await verifyIsolation?.(url.origin)) !== true)
	)
		throw new Error('Unsupported runtime');
	const response = await fetch(`${url.origin}/.well-known/web-tiles/restricted.json`, {
		credentials: 'omit',
		redirect: 'error',
		cache: 'no-store',
		referrerPolicy: 'no-referrer',
		signal: AbortSignal.timeout(5000)
	});
	if (!response.ok || response.redirected) throw new Error('Missing runtime profile');
	const profile = await response.json();
	if (profile?.version !== 1 || profile.network !== 'restricted' || profile.atproto !== true)
		throw new Error('Unsupported runtime profile');
}
