import { Video } from '@sketchyicons/svelte/icons/video';
import { mark, outline } from './mark.js';

export default mark(
	'atmoLive',
	'Atmo Live',
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
  <rect width="40" height="40" rx="11" fill="#18181b"/>
  <g transform="translate(6 6) scale(1.1667)" fill="none" stroke="#60a5fa" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M16.44 12.94Q18.18 15.39 21.27 16.57C21.27 16.55 21.64 16.8 21.81 16.43C22.02 16.5 21.93 16.21 22.11 16.06Q22.86 11.97 21.89 7.97C21.88 7.78 21.83 7.45 21.73 7.49C21.62 7.45 21.53 7.52 21.2 7.37Q19.07 9.73 16.51 10.57"/>
    <path d="M3.51 6.39Q9 5.81 14.55 5.74C14.98 5.57 15.7 6.51 15.65 8.36Q16.78 12 15.43 16.18C16.28 16.64 15.55 17.66 14.5 18.14Q9 17.03 3.82 17.59C2.22 18.43 1.32 17.15 1.97 16.46Q2.2 12 1.43 8.32C2.29 7.17 3.33 5.61 4.14 6.21Q3.7 6.37 4.98 6.09"/>
  </g>
</svg>`,
	outline(Video, 1.75)
);
