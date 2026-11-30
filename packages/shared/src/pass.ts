import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The way into a map that needs a login (its LOGIN_REQUIRED). The portal's session cookie
 * stays on the portal's host: the portal signs a ticket naming the visitor's session with a
 * secret both sites share, the map checks it and keeps its own signed pass in a cookie, then
 * asks web_sessions at each request whether that session still runs.
 */

/** A ticket goes from the portal to the map and lasts a minute; a pass lives in the map's cookie. */
export type Kind = 'ticket' | 'pass';

export interface Signed {
	kind: Kind;
	/** The portal's session id: the SHA-256 of its cookie token, never the token. */
	sid: string;
	/** Seconds since 1970. */
	exp: number;
}

/** Long enough for the redirect to the map, short enough that a ticket in a log is stale. */
export const TICKET_SECONDS = 60;

function mac(data: string, secret: string): string {
	return createHmac('sha256', secret).update(data).digest('base64url');
}

export function sign(value: Signed, secret: string): string {
	const data = Buffer.from(JSON.stringify(value)).toString('base64url');
	return `${data}.${mac(data, secret)}`;
}

/** The session id a ticket or pass names, or null when it is forged, stale or of the other kind. */
export function readSigned(
	value: string | null | undefined,
	kind: Kind,
	secret: string,
	now = Date.now()
): string | null {
	const [data, signature, ...rest] = (value ?? '').split('.');
	if (!data || !signature || rest.length > 0) return null;
	const expected = Buffer.from(mac(data, secret));
	const given = Buffer.from(signature);
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
	try {
		const signed = JSON.parse(Buffer.from(data, 'base64url').toString()) as Partial<Signed>;
		if (signed.kind !== kind || typeof signed.sid !== 'string' || typeof signed.exp !== 'number')
			return null;
		return signed.exp * 1000 > now ? signed.sid : null;
	} catch {
		return null;
	}
}
