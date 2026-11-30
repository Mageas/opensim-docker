import { fail, redirect } from '@sveltejs/kit';
import { loginForm, parseForm } from 'shared/server/forms';
import { authenticate, findAccountId } from 'shared/server/opensim/accounts';
import { addressKey } from 'shared/server/rate-limit';
import { ADMIN_LEVEL } from '#lib/levels.js';
import { loginAttemptsByAddress, loginFailures } from '#lib/server/rate-limit.js';
import { runtime } from '#lib/server/runtime.js';
import { setSessionCookie } from '#lib/server/session-cookie.js';
import { createSession, invalidateSession } from '#lib/server/sessions.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.admin) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, cookies, locals, getClientAddress }) => {
		const formData = await request.formData();
		const typedName = formData.get('avatarName');
		const values = { avatarName: typeof typedName === 'string' ? typedName : '' };

		const address = addressKey(getClientAddress());
		if (!loginAttemptsByAddress.take(address))
			return fail(429, { values, error: 'rate_limited' as const });

		const form = parseForm(loginForm, formData);
		if (!form.ok) return fail(400, { values, errors: form.errors });

		const { firstName, lastName } = form.data.avatarName;
		const { db } = runtime();
		// Counted on the account too, so that guesses spread over many addresses still stop.
		// A name that is no account counts under what was typed.
		const account =
			(await findAccountId(db, firstName, lastName)) ?? `${firstName} ${lastName}`.toLowerCase();
		if (!loginFailures.take(account, address))
			return fail(429, { values, error: 'rate_limited' as const });

		const result = await authenticate(db, firstName, lastName, form.data.password);
		// Only wrong passwords stay counted, whatever the account's level.
		if (result.ok || result.reason === 'account_disabled') loginFailures.reset(account, address);
		// A resident with the right password gets the same answer, so the page never confirms one.
		if (!result.ok || result.user.level < ADMIN_LEVEL) {
			return fail(400, { values, error: 'credentials_invalid' as const });
		}

		if (locals.session) await invalidateSession(db, locals.session.id);
		const { token, session } = await createSession(db, result.user.id);
		setSessionCookie(cookies, token, session.expiresAt);
		redirect(303, '/');
	}
};
