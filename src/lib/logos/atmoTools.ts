import { Toolbox } from '@sketchyicons/svelte/icons/toolbox';
import { mark, outline } from './mark.js';

export default mark(
	'atmoTools',
	'atmo.tools',
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<rect width="32" height="32" rx="7" fill="#2459ed"/>
<g transform="translate(4 4) scale(.75)"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.96 11.79Q16.49 14 15.94 16.03"/>
<path d="M15.79 6.44Q15.87 5 15.61 4.16C16.09 3.42 14.34 2.61 14.08 2.27Q12 2.27 10.19 1.81C8.13 1.69 7.88 2.66 8.12 4.1Q8.02 5 8.07 6.09"/>
<path d="M17.21 6.18C17.31 6.2 18.06 6.76 18.44 6.67Q20.06 7.94 21.46 9.53C22.15 10 22.32 10.54 21.68 10.77Q23.25 15 22.17 19.27C21.75 20.23 21.03 21.25 20.12 21.28Q12 22.42 3.53 20.58C3.68 21.26 1.58 19.39 2.24 18.97Q1.96 15 2.26 11.33C1.75 10.82 1.91 10.39 2.87 9.24Q3.73 7.73 5.24 6.35C5.68 6.31 6.38 5.95 6.85 6.07Q12 6.37 16.96 6.24"/>
<path d="M2.09 13.92Q12 15.03 21.93 13.89"/>
<path d="M7.91 12.05Q7.72 14 8.02 16.2"/></svg></g>
</svg>`,
	outline(Toolbox)
);
