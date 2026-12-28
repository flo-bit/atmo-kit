<script lang="ts">
	import { posterType } from './poster-type.js';
	import { coverPalette, hashSeed, type EventCoverDesign } from './designs.js';
	let {
		seed: key,
		name: rawName,
		date = '',
		design,
		accent: color
	}: {
		seed: string | number;
		name?: unknown;
		/** A short, already formatted date in the event's time zone. */
		date?: string;
		design?: EventCoverDesign;
		accent?: string;
	} = $props();
	const id = $props.id();
	const seed = $derived(typeof key === 'number' ? key >>> 0 : hashSeed(key));
	const name = $derived(typeof rawName === 'string' ? rawName.trim() : '');
	const style = $derived(
		design ??
			(name
				? (['swiss', 'modular', 'ticket', 'swiss', 'editorial', 'modular', 'gig'] as const)[
						seed % 7
					]
				: 'modular')
	);
	const [paper, ink, accent] = $derived(coverPalette(seed, style, color));
	const type = $derived.by(() => {
		switch (style) {
			case 'gig':
				return posterType(name.toUpperCase(), 205, 152, true);
			case 'ticket':
				return posterType(name, 162, 108);
			case 'editorial':
				return posterType(name, 189, 128);
			case 'waves':
				return posterType(name, 202, 97);
			case 'bold':
				return posterType(name.toUpperCase(), 212, 150, true);
			case 'minimal':
				return posterType(name, 194, 109);
			case 'dark':
				return posterType(name, 208, 105);
			case 'gradient':
				return posterType(name, 196, 128);
			default:
				return posterType(name, 214, 140);
		}
	});
</script>

{#snippet title(x: number, y: number, centered = false)}
	<g text-anchor="middle" font-size={type.size}>
		{#each type.lines as line, i (i)}
			<text
				x={centered ? x : x + line.width / 2}
				y={y + type.size * 0.34 + (i - (type.lines.length - 1) / 2) * type.step}
				textLength={line.width}
				lengthAdjust="spacingAndGlyphs"
				direction="ltr"
				style="unicode-bidi:plaintext">{line.text}</text
			>
		{/each}
	</g>
{/snippet}

<svg
	viewBox="0 0 240 240"
	width="100%"
	height="100%"
	aria-hidden="true"
	fill={ink}
	font-family="Helvetica Neue, Arial, sans-serif"
	font-weight="900"
>
	<rect width="240" height="240" fill={paper} />
	{#if style === 'swiss'}
		{@render title(12, 12 + (type.lines.length * type.step) / 2)}
		<path d="M14 174H153" stroke={ink} stroke-width="3" />
		<text x="13" y="195" font-size="16">{date.toUpperCase()}</text>
		{#each Array(6).keys() as i (i)}
			<rect x="186" y="158" width="13" height="78" transform={`rotate(${i * 30} 192.5 197)`} />
		{/each}
	{:else if style === 'ticket'}
		<g transform="rotate(-8 120 120)">
			<rect x="29" y="23" width="189" height="205" rx="6" fill={accent} />
			<rect x="24" y="17" width="189" height="205" rx="6" />
			<g fill={paper}>
				<path d="M36 50H201V52H36Z" />
				<text x="36" y="42" font-size="16" font-family="monospace">{date.toUpperCase()}</text>
				<path d="M193 25L195 32L202 34L195 36L193 43L191 36L184 34L191 32Z" />
				{@render title(37, 111)}
				<circle cx="24" cy="173" r="9" /><circle cx="213" cy="173" r="9" />
				<path d="M32 173H205" stroke={paper} stroke-width="1.5" stroke-dasharray="4 3" />
				<path
					d="M37 198H201"
					stroke={paper}
					stroke-width="24"
					stroke-dasharray="2 1 4 2 1 2 3 1 1 1 1 3 2 2 5 1 1 2"
				/>
			</g>
		</g>
	{:else if style === 'editorial'}
		<g fill="none" stroke={ink}>
			<rect x="9" y="9" width="222" height="222" rx="52" />
			<rect x="13" y="13" width="214" height="214" rx="48" />
			{#each Array(7).keys() as i (i)}<ellipse
					cx="120"
					cy="38"
					rx="39"
					ry="9"
					transform={`rotate(${i * 7 - 21} 120 38)`}
				/>{/each}
		</g>
		<g font-family="Times New Roman, serif" font-style="italic" font-weight="400">
			{@render title(120, 124, true)}
		</g>
		<text x="120" y="210" text-anchor="middle" font-size="11" letter-spacing="2"
			>{date.toUpperCase()}</text
		>
	{:else if style === 'modular'}
		{#each Array(9).keys() as i (i)}
			<g
				transform={`translate(${(i % 3) * 80} ${Math.floor(i / 3) * 80}) rotate(${((seed >>> (i * 3)) % 4) * 90} 40 40)`}
			>
				{#if (seed >>> i) % 3 === 0}
					<circle cx="40" cy="40" r="40" /><circle cx="40" cy="40" r="19" fill={accent} />
				{:else if (seed >>> i) % 3 === 1}
					<path d="M0 0A80 80 0 0 1 80 80H0Z" /><path
						d="M0 40A40 40 0 0 1 40 80H0Z"
						fill={accent}
					/>
				{:else}
					<path d="M0 0H80V80H0Z" fill={accent} /><path d="M0 0H80L0 80Z" />
				{/if}
			</g>
		{/each}
	{:else if style === 'geometric'}
		<g transform={`rotate(${((seed >>> 4) % 4) * 90} 120 120)`}>
			<path d="M0 0H240L0 240Z" />
			<circle cx="120" cy="120" r="91" fill={accent} />
			<path d="M56 184A91 91 0 0 1 184 56Z" fill={paper} />
			{#each Array(6).keys() as i (i)}
				<path
					d={`M${120 + i * 20} 240V${120 + i * 20}H240`}
					fill="none"
					stroke={ink}
					stroke-width="10"
				/>
			{/each}
		</g>
	{:else if style === 'bold'}
		<rect width="240" height="240" fill={ink} />
		<g fill={paper}>
			<text x="14" y="27" font-size="16" letter-spacing="1">{date.toUpperCase()}</text>
			<path d="M14 39H226V42H14Z" />
			<path d="M182 11h44v18h-44z" fill={accent} />
			<g stroke={paper} stroke-width={type.size * 0.032}
				>{@render title(14, 224 - (type.lines.length * type.step) / 2)}</g
			>
		</g>
	{:else if style === 'minimal'}
		<rect width="240" height="240" fill="#faf6ed" />
		<circle cx="120" cy="37" r="15" fill={paper} />
		<path d="M120 22A15 15 0 0 1 120 52Z" fill={ink} />
		<g fill="#221f28" font-family="Georgia, serif" font-weight="400">
			{@render title(120, 119, true)}
			<text x="120" y="211" font-size="12" letter-spacing="1.6" text-anchor="middle"
				>{date.toUpperCase()}</text
			>
		</g>
	{:else if style === 'waves'}
		<text x="120" y="27" font-size="13" text-anchor="middle" letter-spacing="1.5"
			>{date.toUpperCase()}</text
		>
		{@render title(120, 91, true)}
		{#each Array(6).keys() as i (i)}
			<path
				transform={`translate(0 ${i * 15})`}
				d="M0 166Q30 138 60 166T120 166T180 166T240 166V260H0Z"
				fill={i % 2 ? ink : accent}
			/>
		{/each}
	{:else if style === 'dark'}
		<defs>
			<linearGradient {id} x2="0" y2="1">
				<stop stop-color={accent} /><stop offset=".38" stop-color={paper} /><stop
					offset="1"
					stop-color="#100e1a"
				/>
			</linearGradient>
		</defs>
		<rect width="240" height="240" fill="#100e1a" />
		<path d="M16 91A104 78 0 0 1 224 91Z" fill={`url(#${id})`} />
		<g fill="#fff7ed">
			{@render title(16, 201 - (type.lines.length * type.step) / 2)}
			<text x="16" y="226" font-size="11" letter-spacing="2">{date.toUpperCase()}</text>
		</g>
	{:else if style === 'gradient' || style === 'plain'}
		<defs>
			<radialGradient {id} cx={`${25 + (seed % 51)}%`} cy={`${30 + ((seed >>> 8) % 41)}%`} r="69%">
				<stop stop-color={paper} /><stop offset=".42" stop-color={paper} /><stop
					offset=".82"
					stop-color={accent}
				/><stop offset="1" stop-color={ink} />
			</radialGradient>
		</defs>
		<rect width="240" height="240" fill={`url(#${id})`} />
		{#if style === 'gradient'}
			<rect width="240" height="240" fill={paper} opacity=".55" />
			{@render title(120, 107, true)}
			<text x="120" y="204" text-anchor="middle" font-size="13" letter-spacing="1"
				>{date.toUpperCase()}</text
			>
		{/if}
	{:else}
		<g transform="rotate(-7 120 120)">
			<path d="M-10 14H250V35H-10Z M-10 205H250V226H-10Z" />
			<g fill={paper} font-size="15" text-anchor="middle" letter-spacing="2">
				<text x="120" y="30">★ ★ ★ ★ ★ ★ ★</text>
				<text x="120" y="221">{date.toUpperCase()}</text>
			</g>
			<g fill={accent} transform="translate(3 3)">{@render title(120, 120, true)}</g>
			<g stroke={ink} stroke-width={type.size * 0.026}>{@render title(120, 120, true)}</g>
		</g>
	{/if}
</svg>
