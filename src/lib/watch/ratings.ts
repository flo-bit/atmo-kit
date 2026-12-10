/**
 * Ratings are whole numbers from 1 to 10, shown as half stars out of 5; 0 means a review
 * without a rating.
 */

export const MAX_RATING = 10;

/** A record's rating as a whole number from 0 to 10; anything else is 0, no rating. */
export function normalizeRating(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
	return Math.max(0, Math.min(MAX_RATING, Math.round(value)));
}

/** Between 0 and 10; anything that is not a number is 0. */
const clamp = (rating: number) =>
	Number.isFinite(rating) ? Math.max(0, Math.min(MAX_RATING, rating)) : 0;

/** Stars out of 5, in halves: 7 → 3.5. */
export function ratingStars(rating: number): number {
	return clamp(rating) / 2;
}

/** For screen readers: `8 out of 10, 4 out of 5 stars`. */
export function ratingLabel(rating: number): string {
	const value = clamp(rating);
	return `${value} out of 10, ${value / 2} out of 5 stars`;
}

/** The rating as text: 7 → `★★★½`; empty for no rating. */
export function starText(rating: number): string {
	const value = ratingStars(rating);
	return `${'★'.repeat(Math.floor(value))}${value % 1 ? '½' : ''}`;
}
