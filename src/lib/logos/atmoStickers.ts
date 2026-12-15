import { Sticker } from '@sketchyicons/svelte/icons/sticker';
import { mark, outline } from './mark.js';

export default mark(
	'atmoStickers',
	'Atmo Stickers',
	`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
 <rect width="64" height="64" rx="14" fill="#db176b"/>
 <g transform="rotate(-10 32 32)">
  <path d="M33 53a21 21 0 1 1 20-20L33 53Z" fill="#fff"/>
  <path d="M33 53c1-14 6-20 20-20Z" fill="#ffa9ce"/>
  <path d="M23 25v3m14-3v3M21 34q6 8 13 1" stroke="#db176b" stroke-width="4" stroke-linecap="round" fill="none"/>
 </g>
</svg>`,
	outline(Sticker)
);
