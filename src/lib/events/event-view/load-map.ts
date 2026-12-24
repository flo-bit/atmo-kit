/** MapLibre is large, so the map is a module of its own, fetched when a map is shown. */
export const loadMap = () => import('../Map.svelte');
