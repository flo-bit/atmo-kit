export type TileNetwork = 'standard' | 'none';

/** Standard DASL playback does not attest to network isolation. */
export async function checkTileNetwork(
	loadDomain: string | undefined,
	network: TileNetwork,
	verifyIsolation?: (origin: string) => Promise<boolean>
): Promise<void> {
	if (!loadDomain) throw new Error('An explicit loading server is required');
	const url = new URL(/^https?:\/\//.test(loadDomain) ? loadDomain : `https://${loadDomain}`);
	if (
		!url.hostname.startsWith('load.') ||
		url.protocol !== 'https:' ||
		url.origin === globalThis.location?.origin ||
		url.href !== `${url.origin}/` ||
		(network !== 'standard' && network !== 'none') ||
		(network === 'none' && (await verifyIsolation?.(url.origin)) !== true)
	)
		throw new Error('Unsupported runtime');
}
