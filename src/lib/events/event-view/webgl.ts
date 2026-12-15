/** Whether this browser can draw the map. The canvas it asks with is given back at once. */
export function supportsWebGL2(): boolean {
	try {
		const context = document.createElement('canvas').getContext('webgl2');
		context?.getExtension('WEBGL_lose_context')?.loseContext();
		return !!context;
	} catch {
		return false;
	}
}
