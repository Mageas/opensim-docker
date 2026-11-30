import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from 'shared/server/db';
import { sessionStore } from 'shared/server/sessions';

const HOUR = 60 * 60 * 1000;

/** The admin's sessions, in admin_sessions: 12 hours from login, never extended. */
const store = sessionStore({ name: 'admin_sessions', lifetimeMs: 12 * HOUR, renewWithinMs: 0 });

export const { invalidateSession } = store;

/**
 * A session belongs to the password that opened it, so it notes that password's salt:
 * every new password has a new one, whoever sets it (the avatar on the portal, another
 * admin, the simulator's console).
 */
export async function createSession(db: Queryable, userId: string) {
	const created = await store.createSession(db, userId);
	await db.execute(
		`UPDATE admin_sessions s JOIN auth a ON a.UUID = s.user_id
		 SET s.password_salt = a.passwordSalt
		 WHERE s.id = :id`,
		{ id: created.session.id }
	);
	return created;
}

/** The session and admin behind a cookie token, or null once the password has changed too. */
export async function validateSessionToken(db: Queryable, token: string) {
	const result = await store.validateSessionToken(db, token);
	if (!result) return null;
	const [rows] = await db.execute<RowDataPacket[]>(
		`SELECT 1 FROM admin_sessions s JOIN auth a ON a.UUID = s.user_id
		 WHERE s.id = :id AND s.password_salt = a.passwordSalt`,
		{ id: result.session.id }
	);
	if (rows.length > 0) return result;
	await invalidateSession(db, result.session.id);
	return null;
}
