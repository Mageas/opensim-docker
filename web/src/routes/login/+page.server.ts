import { fail, redirect } from '@sveltejs/kit';
import { authenticate, findAccountId } from 'shared/server/opensim/accounts';
import { loginAttemptsByAddress, loginFailures } from '#lib/server/rate-limit.js';
import { runtime } from '#lib/server/runtime.js';
import { setSessionCookie } from '#lib/server/session-cookie.js';
import { createSession, invalidateSession } from '#lib/server/sessions.js';
import type { Actions, PageServerLoad } from './$types.js';
import { loginForm, parseForm } from 'shared/server/forms';
import { localPath } from 'shared/paths';
import { addressKey } from 'shared/server/rate-limit';

/** `next` is where to go once logged in, such as the map's pass; the account otherwise. */
export const load: PageServerLoad = ({ locals, url }) => {
	const next = localPath(url.searchParams.get('next'), url);
	if (locals.user) redirect(303, next ?? '/account');
	return { next };
};

export const actions: Actions = {
	default: async ({ request, cookies, locals, getClientAddress, url }) => {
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
		// A banned account's password was right too: only wrong ones stay counted.
		if (result.ok || result.reason === 'account_disabled') loginFailures.reset(account, address);
		if (!result.ok) return fail(400, { values, error: result.reason });

		if (locals.session) await invalidateSession(db, locals.session.id);
		const { token, session } = await createSession(db, result.user.id);
		setSessionCookie(cookies, token, session.expiresAt);
		redirect(303, localPath(formData.get('next'), url) ?? '/account');
	}
};
