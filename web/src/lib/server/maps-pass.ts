import { sign, TICKET_SECONDS } from 'shared/pass';

/**
 * The ticket that takes a portal user into a map run with LOGIN_REQUIRED: it names the
 * session, never its cookie token. The map reads it with shared/pass.
 */
export function signTicket(sessionId: string, secret: string, now = Date.now()): string {
	return sign(
		{ kind: 'ticket', sid: sessionId, exp: Math.floor(now / 1000) + TICKET_SECONDS },
		secret
	);
}
