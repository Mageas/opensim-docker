import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { configure, runtime } from '#lib/server/runtime.js';
import { validateSessionToken } from '#lib/server/sessions.js';
import {
	deleteSessionCookie,
	readSessionToken,
	setSessionCookie
} from '#lib/server/session-cookie.js';
import { logError, secureHeaders } from 'shared/server/hooks';

export const init: ServerInit = async () => {
	configure();
	// Fails the start, rather than the first request, when the database is out of reach.
	await runtime().db.query('SELECT 1');
};

const authenticate: Handle = async ({ event, resolve }) => {
	event.locals.user = null;
	event.locals.session = null;

	const token = readSessionToken(event.cookies);
	if (token) {
		const result = await validateSessionToken(runtime().db, token);
		if (result) {
			event.locals.user = result.user;
			event.locals.session = result.session;
			if (result.renewed) setSessionCookie(event.cookies, token, result.session.expiresAt);
		} else {
			deleteSessionCookie(event.cookies);
		}
	}

	return resolve(event);
};

export const handle: Handle = sequence(
	authenticate,
	secureHeaders({
		lang: baseLocale,
		// The login form ends on the map when a map that needs a login sent the visitor.
		formActions: () => {
			const { mapsUrl, mapsPassSecret } = runtime();
			return mapsUrl && mapsPassSecret ? [new URL(mapsUrl).origin] : [];
		}
	})
);

export const handleError = logError;
