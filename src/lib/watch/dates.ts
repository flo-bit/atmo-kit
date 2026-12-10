const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en', {
	year: 'numeric',
	month: 'short',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	timeZone: 'UTC',
	timeZoneName: 'short'
});

const RELATIVE_FORMATTER = new Intl.RelativeTimeFormat('en', { numeric: 'always' });

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/** `Dec 1, 2026, 3:04 PM UTC`, or null. */
export function formatDateTime(value: string | null | undefined) {
	if (!value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : DATE_TIME_FORMATTER.format(date);
}

/** `just now`, `5 minutes ago`, `3 weeks ago`…, or null. */
export function formatRelativeDateTime(value: string | null | undefined, now: number = Date.now()) {
	if (!value) return null;
	const timestamp = Date.parse(value);
	if (Number.isNaN(timestamp) || !Number.isFinite(now)) return null;

	const difference = timestamp - now;
	const absolute = Math.abs(difference);
	if (absolute < MINUTE) return 'just now';

	const [unit, duration] =
		absolute < HOUR
			? (['minute', MINUTE] as const)
			: absolute < DAY
				? (['hour', HOUR] as const)
				: absolute < WEEK
					? (['day', DAY] as const)
					: absolute < MONTH
						? (['week', WEEK] as const)
						: absolute < YEAR
							? (['month', MONTH] as const)
							: (['year', YEAR] as const);

	return RELATIVE_FORMATTER.format(Math.floor(absolute / duration) * Math.sign(difference), unit);
}
