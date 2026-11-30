import { fail, redirect } from '@sveltejs/kit';
import { deleteAccountForm } from '#lib/server/forms.js';
import { requireUser } from '#lib/server/guards.js';
import { BalanceMismatchError, forfeitBalance } from '#lib/server/money/balance.js';
import { getBalance } from 'shared/server/money-server';
import { deleteCustomer, getCustomerId } from 'shared/server/stripe-customers';
import {
	checkPassword,
	deleteAccount,
	DeletionBlockedError,
	getDeletionBlocker
} from 'shared/server/opensim/accounts';
import { passwordFailuresByAccount } from '#lib/server/rate-limit.js';
import { runtime } from '#lib/server/runtime.js';
import { deleteSessionCookie } from '#lib/server/session-cookie.js';
import type { Actions, PageServerLoad } from './$types.js';
import { fieldError, parseForm } from 'shared/server/forms';

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireUser(locals);
	const { db, moneyServer } = runtime();
	const [blocker, balance] = await Promise.all([
		getDeletionBlocker(db, user.id),
		moneyServer ? getBalance(db, user.id) : null
	]);
	return { blocker, balance: balance ?? 0 };
};

export const actions: Actions = {
	default: async ({ request, cookies, locals }) => {
		const user = requireUser(locals);
		if (passwordFailuresByAccount.isLimited(user.id))
			return fail(429, { error: 'rate_limited' as const });

		const form = parseForm(deleteAccountForm, await request.formData());
		if (!form.ok) return fail(400, { errors: form.errors });

		const { db, payments, moneyServer } = runtime();
		if (!(await checkPassword(db, user.id, form.data.password))) {
			passwordFailuresByAccount.hit(user.id);
			return fail(400, { errors: fieldError(deleteAccountForm, 'password', 'password_wrong') });
		}
		passwordFailuresByAccount.reset(user.id);

		// Checked before the currency goes: an account that stays keeps what it has.
		const blocker = await getDeletionBlocker(db, user.id);
		if (blocker) return fail(409, { error: blocker });
		if (moneyServer) {
			try {
				await forfeitBalance(db, moneyServer, user.id, form.data.balance);
			} catch (error) {
				if (error instanceof BalanceMismatchError) {
					return fail(400, {
						errors: fieldError(deleteAccountForm, 'balance', 'balance_mismatch')
					});
				}
				// Refused, or no answer: the account stays, with the currency it still has.
				console.error(`[account] the currency of ${user.id} was not taken back`, error);
				return fail(502, { error: 'balance_not_cleared' as const });
			}
		}

		const customerId = payments ? await getCustomerId(db, user.id) : null;
		try {
			await deleteAccount(db, user.id);
		} catch (error) {
			if (error instanceof DeletionBlockedError) return fail(409, { error: error.blocker });
			throw error;
		}
		if (payments && customerId) {
			// The account is gone either way: a failure only leaves a customer at Stripe.
			await deleteCustomer(payments.stripe, customerId).catch((error: unknown) => {
				console.error(`[account] Stripe customer ${customerId} was not deleted`, error);
			});
		}
		deleteSessionCookie(cookies);
		redirect(303, '/?done=deleted');
	}
};
