import { Radio } from '@sketchyicons/svelte/icons/radio';
import { mark, outline } from './mark.js';

export default mark(
	'atmoStream',
	'stream.atmo.watch',
	`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
	<rect width="64" height="64" rx="14" fill="#ec003f" />
	<svg x="10" y="10" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M15.91 7.53C19.53 10.34 19.23 14.16 16 16.15" />
		<path d="M19.6 4.78C23.09 8.54 22.35 15.53 18.98 18.83" />
		<path d="M4.83 18.73C1.72 15.5 1.86 8.29 5.27 5.21" />
		<path d="M8.3 16.57C4.73 14.05 4.33 10.55 8.21 7.73" />
		<path d="M12.49 10.2C12.53 10.51 14.44 10.8 13.4 11.83C13.56 12.62 13.3 13.75 11.98 14.15C10.83 13.9 9.99 12.79 9.65 12.17C9.32 11.08 10.27 9.88 11.9 9.85Q12.18 9.51 12.19 9.56" />
	</svg>
</svg>`,
	outline(Radio)
);
