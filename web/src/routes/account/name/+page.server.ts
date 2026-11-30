import { fail, redirect } from '@sveltejs/kit';
import { changeNameForm } from '#lib/server/forms.js';
import { requireUser } from '#lib/server/guards.js';
import { getCustomerId, renameCustomer } from 'shared/server/stripe-customers';
import {
	changeName,
	checkPassword,
	getNameChangeState,
	NameChangeRefusedError,
	NameTakenError
} from 'shared/server/opensim/accounts';
import { passwordFailuresByAccount } from '#lib/server/rate-limit.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';
import { fieldError, parseForm, passwordContainsName } from 'shared/server/forms';

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireUser(locals);
	return await getNameChangeState(runtime().db, user.id);
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const user = requireUser(locals);
		if (passwordFailuresByAccount.isLimited(user.id))
			return fail(429, { error: 'rate_limited' as const });

		const formData = await request.formData();
		const typedName = formData.get('avatarName');
		const values = { avatarName: typeof typedName === 'string' ? typedName : '' };
		const form = parseForm(changeNameForm, formData);
		if (!form.ok) return fail(400, { errors: form.errors, values });

		const { db, payments } = runtime();
		if (!(await checkPassword(db, user.id, form.data.password))) {
			passwordFailuresByAccount.hit(user.id);
			return fail(400, {
				errors: fieldError(changeNameForm, 'password', 'password_wrong'),
				values
			});
		}
		passwordFailuresByAccount.reset(user.id);

		const name = form.data.avatarName;
		if (passwordContainsName(form.data.password, name)) {
			return fail(400, {
				errors: fieldError(changeNameForm, 'avatarName', 'name_in_password'),
				values
			});
		}

		try {
			await changeName(db, user.id, name);
		} catch (error) {
			if (error instanceof NameTakenError) {
				return fail(409, {
					errors: fieldError(changeNameForm, 'avatarName', 'name_taken'),
					values
				});
			}
			if (error instanceof NameChangeRefusedError) {
				if (error.reason === 'name_unchanged') {
					return fail(400, {
						errors: fieldError(changeNameForm, 'avatarName', 'name_unchanged'),
						values
					});
				}
				return fail(409, { error: error.reason, values });
			}
			throw error;
		}

		const customerId = payments ? await getCustomerId(db, user.id) : null;
		if (payments && customerId) {
			// The avatar has its new name either way: a failure only leaves the old one at Stripe.
			await renameCustomer(payments.stripe, customerId, name).catch((error: unknown) => {
				console.error(`[account] Stripe customer ${customerId} kept the old name`, error);
			});
		}
		redirect(303, '/account?done=name');
	}
};
