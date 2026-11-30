import type { Cookies } from '@sveltejs/kit';
import type { RowDataPacket } from 'mysql2/promise';
import { dev } from '$app/env';
import { sign } from 'shared/pass';
import type { Db } from 'shared/server/db';

/**
 * The map's side of the way in for portal users (shared/pass): its own signed pass in a
 * cookie, and the check that the portal session behind it still runs, so logging out of
 * the portal closes the map too.
 */

/** When the portal session ends, or null once it has: logged out, expired or replaced. */
export async function sessionEnd(db: Db, sid: string, now = new Date()): Promise<Date | null> {
	const [rows] = await db.query<(RowDataPacket & { expires_at: Date })[]>(
		'SELECT expires_at FROM web_sessions WHERE id = ? AND expires_at > ?',
		[sid, now]
	);
	return rows[0]?.expires_at ?? null;
}

/** __Host- ties the cookie to this exact origin over HTTPS; `vite dev` serves plain HTTP. */
const COOKIE = dev ? 'pass' : '__Host-pass';
const OPTIONS = { path: '/', httpOnly: true, secure: !dev, sameSite: 'lax' } as const;

export function readPassCookie(cookies: Cookies): string | undefined {
	return cookies.get(COOKIE);
}

/** The pass lasts as long as the portal session did when it was given. */
export function setPassCookie(cookies: Cookies, sid: string, end: Date, secret: string): void {
	const exp = Math.floor(end.getTime() / 1000);
	cookies.set(COOKIE, sign({ kind: 'pass', sid, exp }, secret), { ...OPTIONS, expires: end });
}

export function deletePassCookie(cookies: Cookies): void {
	cookies.delete(COOKIE, OPTIONS);
}
