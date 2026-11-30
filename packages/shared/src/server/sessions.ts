import { createHash, randomBytes } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from './db.js';

/**
 * Sessions live in a table of their own per site. The cookie holds a random token; the table
 * holds only its SHA-256, so a leaked table gives no usable cookie.
 */

export interface SessionTable {
	/** A table that setup-db creates, named in code, never from input. */
	name: string;
	lifetimeMs: number;
	/** A session used this close to its end is extended, so an active user stays logged in. */
	renewWithinMs: number;
}

export interface SessionUser {
	id: string;
	firstName: string;
	lastName: string;
	/** UserLevel, read again at each request: 200 and above is a grid god in OpenSim. */
	level: number;
}

export interface Session {
	id: string;
	userId: string;
	expiresAt: Date;
}

interface SessionRow extends RowDataPacket {
	user_id: string;
	expires_at: Date;
	FirstName: string;
	LastName: string;
	UserLevel: number;
}

export function generateSessionToken(): string {
	return randomBytes(32).toString('base64url');
}

export function sessionIdFromToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

/** The session functions of one site, working on its table. */
export function sessionStore({ name: table, lifetimeMs, renewWithinMs }: SessionTable) {
	async function createSession(
		db: Queryable,
		userId: string,
		now = new Date()
	): Promise<{ token: string; session: Session }> {
		const token = generateSessionToken();
		const session: Session = {
			id: sessionIdFromToken(token),
			userId,
			expiresAt: new Date(now.getTime() + lifetimeMs)
		};
		await db.execute(`DELETE FROM \`${table}\` WHERE expires_at <= :now`, { now });
		await db.execute(
			`INSERT INTO \`${table}\` (id, user_id, created_at, expires_at) VALUES (:id, :userId, :now, :expiresAt)`,
			{ id: session.id, userId, now, expiresAt: session.expiresAt }
		);
		return { token, session };
	}

	/**
	 * The session and account behind a cookie token, or null when the token is unknown, the
	 * session has expired or the account is gone. `renewed` tells the caller to resend the cookie.
	 */
	async function validateSessionToken(
		db: Queryable,
		token: string,
		now = new Date()
	): Promise<{ session: Session; user: SessionUser; renewed: boolean } | null> {
		const id = sessionIdFromToken(token);
		const [rows] = await db.execute<SessionRow[]>(
			`SELECT s.user_id, s.expires_at, a.FirstName, a.LastName, a.UserLevel
			 FROM \`${table}\` s
			 JOIN UserAccounts a ON a.PrincipalID = s.user_id
			 WHERE s.id = :id`,
			{ id }
		);
		const row = rows[0];
		if (!row) return null;

		const session: Session = { id, userId: row.user_id, expiresAt: row.expires_at };
		if (session.expiresAt.getTime() <= now.getTime()) {
			await invalidateSession(db, id);
			return null;
		}

		let renewed = false;
		if (session.expiresAt.getTime() - now.getTime() < renewWithinMs) {
			session.expiresAt = new Date(now.getTime() + lifetimeMs);
			await db.execute(`UPDATE \`${table}\` SET expires_at = :expiresAt WHERE id = :id`, {
				expiresAt: session.expiresAt,
				id
			});
			renewed = true;
		}

		return {
			session,
			user: {
				id: session.userId,
				firstName: row.FirstName,
				lastName: row.LastName,
				level: row.UserLevel
			},
			renewed
		};
	}

	async function invalidateSession(db: Queryable, sessionId: string): Promise<void> {
		await db.execute(`DELETE FROM \`${table}\` WHERE id = :sessionId`, { sessionId });
	}

	async function invalidateUserSessions(db: Queryable, userId: string): Promise<void> {
		await db.execute(`DELETE FROM \`${table}\` WHERE user_id = :userId`, { userId });
	}

	return { createSession, validateSessionToken, invalidateSession, invalidateUserSessions };
}
