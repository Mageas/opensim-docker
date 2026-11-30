import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { ADMIN_LEVEL } from '#lib/levels.js';
import { configure, runtime } from '#lib/server/runtime.js';
import { invalidateSession, validateSessionToken } from '#lib/server/sessions.js';
import { deleteSessionCookie, readSessionToken } from '#lib/server/session-cookie.js';
import { logError, secureHeaders } from 'shared/server/hooks';

export const init: ServerInit = async () => {
	configure();
	// Fails the start, rather than the first request, when the database is out of reach.
	await runtime().db.query('SELECT 1');
};

const authenticate: Handle = async ({ event, resolve }) => {
	event.locals.admin = null;
	event.locals.session = null;

	const token = readSessionToken(event.cookies);
	if (token) {
		const { db } = runtime();
		const result = await validateSessionToken(db, token);
		// The level comes with every request, so an admin whose rights go is out at once.
		if (result && result.user.level >= ADMIN_LEVEL) {
			event.locals.admin = result.user;
			event.locals.session = result.session;
		} else {
			if (result) await invalidateSession(db, result.session.id);
			deleteSessionCookie(event.cookies);
		}
	}

	return resolve(event);
};

export const handle: Handle = sequence(
	authenticate,
	secureHeaders({ lang: baseLocale, noIndex: true })
);

export const handleError = logError;
