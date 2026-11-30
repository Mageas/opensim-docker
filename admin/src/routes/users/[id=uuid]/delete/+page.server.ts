import { fail, redirect } from '@sveltejs/kit';
import { transaction } from 'shared/server/db';
import { fieldError } from 'shared/server/forms';
import { deleteForm, parseForm } from '#lib/server/forms.js';
import { deleteAccountRows, DeletionBlockedError } from 'shared/server/opensim/accounts';
import { deleteCustomer, getCustomerId } from 'shared/server/stripe-customers';
import { recordAction } from '#lib/server/audit.js';
import { getAdminDeletionBlocker, requireAvatar } from '#lib/server/avatars.js';
import { getBalance } from 'shared/server/money-server';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals, params }) => {
	const admin = requireAdmin(locals);
	const { db, stripe, moneyServer } = runtime();
	const avatar = await requireAvatar(db, params.id);
	const balance = moneyServer ? await getBalance(db, avatar.id) : null;
	return {
		avatar,
		blocker: await getAdminDeletionBlocker(db, avatar, admin.id, !!stripe, balance)
	};
};

export const actions: Actions = {
	default: async ({ request, locals, params }) => {
		const admin = requireAdmin(locals);
		const { db, stripe, moneyServer } = runtime();
		const avatar = await requireAvatar(db, params.id);
		const name = `${avatar.firstName} ${avatar.lastName}`;

		const balance = moneyServer ? await getBalance(db, avatar.id) : null;
		const blocker = await getAdminDeletionBlocker(db, avatar, admin.id, !!stripe, balance);
		if (blocker) return fail(409, { blocker });
		const form = parseForm(deleteForm, await request.formData());
		if (!form.ok || form.data.confirmation !== name) {
			return fail(400, {
				errors: fieldError(deleteForm, 'confirmation', 'confirmation_mismatch')
			});
		}

		const customerId = stripe ? await getCustomerId(db, avatar.id) : null;
		try {
			await transaction(db, async (connection) => {
				await deleteAccountRows(connection, avatar.id);
				await connection.execute('DELETE FROM admin_sessions WHERE user_id = :id', {
					id: avatar.id
				});
				await recordAction(connection, {
					admin,
					kind: 'avatar.delete',
					target: { id: avatar.id, name }
				});
			});
		} catch (error) {
			if (error instanceof DeletionBlockedError) return fail(409, { blocker: error.blocker });
			throw error;
		}
		if (stripe && customerId) {
			// The account is gone either way: a failure only leaves a customer at Stripe.
			await deleteCustomer(stripe, customerId).catch((error: unknown) => {
				console.error(`[avatars] Stripe customer ${customerId} was not deleted`, error);
			});
		}
		redirect(303, '/users?done=deleted');
	}
};
