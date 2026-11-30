import { sessionStore } from 'shared/server/sessions';

const DAY = 24 * 60 * 60 * 1000;
export const SESSION_LIFETIME_MS = 30 * DAY;

/** The portal's sessions, in web_sessions. A session used in its last 15 days is extended. */
export const { createSession, validateSessionToken, invalidateSession, invalidateUserSessions } =
	sessionStore({ name: 'web_sessions', lifetimeMs: SESSION_LIFETIME_MS, renewWithinMs: 15 * DAY });
