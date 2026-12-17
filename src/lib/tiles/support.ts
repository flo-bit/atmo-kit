/** What this browser can do for a tile. */
export type TileSupport = {
	/** The loader's runtime can start at all (service workers, `Promise.withResolvers`). */
	supported: boolean;
	/**
	 * The browser closes every way out of a tile's origin. Only Chromium does: Firefox and
	 * Safari (every browser on iOS included) leave WebRTC open and ignore credentialless
	 * frames, so a tile there can reach a server of its author's choosing.
	 */
	contained: boolean;
};

type Nav = {
	userAgent?: string;
	userAgentData?: { brands?: { brand: string }[] };
	serviceWorker?: unknown;
};

export function tileSupport(nav: Nav | undefined = globalThis.navigator): TileSupport {
	const supported =
		!!nav &&
		'serviceWorker' in nav &&
		!!nav.serviceWorker &&
		typeof (Promise as unknown as { withResolvers?: unknown }).withResolvers === 'function';
	const brands = nav?.userAgentData?.brands;
	const ua = nav?.userAgent ?? '';
	// Chrome on iOS is WebKit and says CriOS, not Chrome/.
	const contained = brands?.length
		? brands.some(({ brand }) => brand === 'Chromium')
		: /\bChrome\/\d/.test(ua) && !/\b(?:Firefox|FxiOS|CriOS|EdgiOS)\//.test(ua);
	return { supported, contained };
}

/**
 * What to tell someone whose tile did not start. Takes the loader's own word: the `code` of a
 * `TileLoadError`, or the `reason` (and `stage`) of a tile's `error` or `stopped` event. The
 * loader's messages are not shown: they can carry text the tile's author chose.
 */
export function tileProblem(code: string | undefined, stage?: string): string {
	switch (code) {
		case 'isolation':
			return 'This mini-app cannot run safely here.';
		case 'unsupported':
			return 'This browser is too old to run mini-apps.';
		case 'worker':
			return 'Mini-apps need third-party storage, which this browser is blocking.';
		case 'timeout':
			return stage === 'dock' || stage === 'shuttle'
				? 'The mini-app service is not answering.'
				: 'This mini-app took too long to load.';
		case 'version':
		case 'frame':
			return 'This mini-app did not start. Reloading the page may help.';
		case 'not-found':
			return 'This mini-app no longer exists.';
		case 'record-changed':
			return 'This mini-app has changed since it was posted.';
		case 'record-invalid':
		case 'integrity':
		case 'destination':
			return 'This mini-app is broken and cannot run.';
		case 'over-budget':
		case 'too-large':
			return 'This mini-app is too large to run here.';
		case 'rate-limited':
		case 'upstream':
		case 'network':
		case 'content':
			return 'This mini-app could not be loaded. Try again later.';
		case 'focus':
			return 'Stopped: it kept taking the keyboard.';
		case 'scroll':
			return 'Stopped: it kept moving the page.';
		case 'blocked':
		case 'navigated':
			return 'Stopped: it tried to leave its frame.';
		default:
			return 'This mini-app could not be started.';
	}
}
