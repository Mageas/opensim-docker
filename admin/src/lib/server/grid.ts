import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from 'shared/server/db';

/** The simulator's own GRID SERVICES account (Constants.servicesGodAgentID), which nobody uses. */
export const SERVICES_ACCOUNT_ID = '6571e388-6218-4574-87db-f9379718315e';

interface CountsRow extends RowDataPacket {
	avatars: number;
	online: number;
}

/**
 * The avatars of the grid, and those in it now. The simulator leaves Online at true after a
 * login that never reached a region, so the second count can run high.
 */
export async function gridCounts(db: Queryable): Promise<{ avatars: number; online: number }> {
	const [rows] = await db.execute<CountsRow[]>(
		`SELECT
		   (SELECT COUNT(*) FROM UserAccounts WHERE PrincipalID <> :services) AS avatars,
		   (SELECT COUNT(*) FROM GridUser WHERE Online = 'true') AS online`,
		{ services: SERVICES_ACCOUNT_ID }
	);
	return { avatars: Number(rows[0].avatars), online: Number(rows[0].online) };
}
