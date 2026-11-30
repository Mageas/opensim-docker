import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from 'shared/server/db';

export const ACTIONS_PER_PAGE = 50;

export interface AdminAction {
	id: number;
	adminName: string;
	action: string;
	targetName: string | null;
	/** What changed, as the change logged it. */
	details: Record<string, string | number> | null;
	createdAt: Date;
}

interface ActionRow extends RowDataPacket {
	id: number;
	admin_name: string;
	action: string;
	target_name: string | null;
	/** mysql2 parses MariaDB's JSON columns. */
	details: Record<string, string | number> | null;
	created_at: Date;
}

interface TotalRow extends RowDataPacket {
	total: number;
}

/** One page of the admins' actions, newest first, and how many there are in all. */
export async function readActions(
	db: Queryable,
	page: number
): Promise<{ actions: AdminAction[]; total: number }> {
	const [totals] = await db.execute<TotalRow[]>('SELECT COUNT(*) AS total FROM admin_actions');
	const [rows] = await db.execute<ActionRow[]>(
		`SELECT id, admin_name, action, target_name, details, created_at
		 FROM admin_actions
		 ORDER BY created_at DESC, id DESC
		 LIMIT :limit OFFSET :offset`,
		{ limit: ACTIONS_PER_PAGE, offset: (page - 1) * ACTIONS_PER_PAGE }
	);
	return {
		total: Number(totals[0].total),
		actions: rows.map((row) => ({
			id: row.id,
			adminName: row.admin_name,
			action: row.action,
			targetName: row.target_name,
			details: row.details,
			createdAt: row.created_at
		}))
	};
}
