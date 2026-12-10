import type { TangledIssueState, TangledRepoRef } from './types.js';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

/** 1715 → "1.7K". */
export const formatCount = (count: number) => compact.format(count);

/** `owner/name`, with the handle when known. */
export const repoLabel = (repo: TangledRepoRef) =>
	`${repo.owner.handle ?? repo.owner.did}/${repo.name}`;

export const stateLabels: Record<TangledIssueState, string> = {
	open: 'Open',
	closed: 'Closed',
	completed: 'Completed',
	merged: 'Merged'
};

const months = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "December 2026" for the first moment of that month. */
export function monthLabel(start: string): string {
	const date = new Date(start.replace(/(\.\d{3})\d+/, '$1'));
	return Number.isNaN(date.getTime()) ? start : months.format(date);
}

/** Only paths and http(s) addresses open; a path stays in the tab. */
export const isPath = (href: string) => /^\/(?!\/)/.test(href);
