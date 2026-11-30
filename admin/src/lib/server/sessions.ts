import { sessionStore } from 'shared/server/sessions';

const HOUR = 60 * 60 * 1000;

/** The admin's sessions, in admin_sessions: 12 hours from login, never extended. */
export const { createSession, validateSessionToken, invalidateSession } = sessionStore({
	name: 'admin_sessions',
	lifetimeMs: 12 * HOUR,
	renewWithinMs: 0
});
