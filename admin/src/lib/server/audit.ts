import type { Queryable } from 'shared/server/db';
import type { SessionUser } from 'shared/server/sessions';

/** What an admin can do, as admin_actions.action stores it. */
export type ActionKind =
	| 'avatar.create'
	| 'avatar.rename'
	| 'avatar.password'
	| 'avatar.email'
	| 'avatar.level'
	| 'avatar.delete'
	| 'currency.add'
	| 'currency.remove'
	| 'avatar.kick'
	| 'region.restart'
	| 'region.message'
	| 'region.oar'
	| 'region.agent_limit'
	| 'region.create'
	| 'region.delete'
	| 'grid.message';

export interface ActionRecord {
	admin: SessionUser;
	kind: ActionKind;
	/** The avatar or region it was about, none for the whole grid. */
	target?: { id: string; name: string };
	/** What changed, such as the name or the level before and after. */
	details?: Record<string, string | number>;
}

/** Logs a change, inside the transaction that makes it, so that one never lands without the other. */
export async function recordAction(
	db: Queryable,
	{ admin, kind, target, details }: ActionRecord,
	now = new Date()
): Promise<void> {
	await db.execute(
		`INSERT INTO admin_actions
		   (admin_id, admin_name, action, target_id, target_name, details, created_at)
		 VALUES (:adminId, :adminName, :kind, :targetId, :targetName, :details, :now)`,
		{
			adminId: admin.id,
			adminName: `${admin.firstName} ${admin.lastName}`,
			kind,
			targetId: target?.id ?? null,
			targetName: target?.name ?? null,
			details: details ? JSON.stringify(details) : null,
			now
		}
	);
}
