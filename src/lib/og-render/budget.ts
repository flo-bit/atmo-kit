interface Statement {
	bind(...values: (string | number)[]): Statement;
}

/** Structural subset of D1. batch must execute as one transaction. */
export interface OgDatabase {
	prepare(sql: string): Statement;
	batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]>;
}

export interface OgBudget {
	db: OgDatabase;
	daily: number;
	cycle: number;
	/** UTC day of month, 1–28. Defaults to 1. */
	startDay?: number;
	/** Last N daily slots for social clients, not an extra allowance. */
	socialReserve?: number;
}

/** Run as an app migration, not in the request path. */
export const ogSchema = [
	`CREATE TABLE IF NOT EXISTS kit_og_budget (
		app TEXT PRIMARY KEY, day TEXT NOT NULL, cycle TEXT NOT NULL,
		daily_attempts INTEGER NOT NULL, cycle_attempts INTEGER NOT NULL, token TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS kit_og_leases (
		app TEXT NOT NULL, image_key TEXT NOT NULL, token TEXT NOT NULL,
		expires_at INTEGER NOT NULL, PRIMARY KEY (app, image_key)
	)`,
	`CREATE INDEX IF NOT EXISTS kit_og_expiry ON kit_og_leases (app, expires_at)`
] as const;

// A fresh random token links the conditional counter update and lease in the
// same transaction. An active lease must prevent even the first INSERT.
export async function claim(
	budget: OgBudget,
	app: string,
	key: string,
	social: boolean,
	now = Date.now()
) {
	const { db, daily, cycle, startDay = 1, socialReserve = 0 } = budget;
	if (
		![daily, cycle, startDay, socialReserve].every(Number.isSafeInteger) ||
		daily < 1 ||
		cycle < 1 ||
		startDay < 1 ||
		startDay > 28 ||
		socialReserve < 0 ||
		socialReserve > daily
	)
		return null;
	const allowance = social ? daily : daily - socialReserve;
	if (!allowance) return null;
	const date = new Date(now);
	const day = date.toISOString().slice(0, 10);
	const month = date.getUTCMonth() - Number(date.getUTCDate() < startDay);
	const period = new Date(Date.UTC(date.getUTCFullYear(), month, startDay))
		.toISOString()
		.slice(0, 10);
	const token = crypto.randomUUID();
	const result = await db.batch([
		db
			.prepare(
				`INSERT INTO kit_og_budget (app, day, cycle, daily_attempts, cycle_attempts, token)
			SELECT ?, ?, ?, 1, 1, ? WHERE NOT EXISTS (
				SELECT 1 FROM kit_og_leases WHERE app = ? AND image_key = ? AND expires_at > ?
			)
			ON CONFLICT(app) DO UPDATE SET
				day = excluded.day, cycle = excluded.cycle, token = excluded.token,
				daily_attempts = CASE WHEN day < excluded.day THEN 1 ELSE daily_attempts + 1 END,
				cycle_attempts = CASE WHEN cycle < excluded.cycle THEN 1 ELSE cycle_attempts + 1 END
			WHERE day <= excluded.day AND cycle <= excluded.cycle
				AND (day < excluded.day OR daily_attempts < ?)
				AND (cycle < excluded.cycle OR cycle_attempts < ?)`
			)
			.bind(app, day, period, token, app, key, now, allowance, cycle),
		db
			.prepare(
				`INSERT OR REPLACE INTO kit_og_leases (app, image_key, token, expires_at)
			SELECT app, ?, token, ? FROM kit_og_budget WHERE app = ? AND token = ?`
			)
			.bind(key, now + 600_000, app, token),
		db
			.prepare(
				`DELETE FROM kit_og_leases WHERE app = ? AND expires_at <= ?
			AND EXISTS (SELECT 1 FROM kit_og_budget WHERE app = ? AND token = ?)`
			)
			.bind(app, now, app, token)
	]);
	if (result[0].meta.changes !== 1 || result[1].meta.changes !== 1) return null;
	// Release only after persistence. Keep failed attempts on cooldown.
	return () =>
		db.batch([
			db
				.prepare(`DELETE FROM kit_og_leases WHERE app = ? AND image_key = ? AND token = ?`)
				.bind(app, key, token)
		]);
}
