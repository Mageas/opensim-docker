import { fail, redirect } from '@sveltejs/kit';
import { transaction } from 'shared/server/db';
import { fieldError } from 'shared/server/forms';
import { parseForm, renameForm } from '#lib/server/forms.js';
import {
	getNameChangeState,
	NAME_LOCK,
	NameChangeRefusedError,
	NameTakenError,
	renameAccount
} from 'shared/server/opensim/accounts';
import { renameCustomer, getCustomerId } from 'shared/server/stripe-customers';
import { recordAction } from '#lib/server/audit.js';
import { requireAvatar } from '#lib/server/avatars.js';
import { tellSimulator } from '#lib/server/regions.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals);
	const { db } = runtime();
	const avatar = await requireAvatar(db, params.id);
	// The portal's monthly limit is the avatar's own: an admin's change neither waits for it nor uses it.
	const { blocker } = await getNameChangeState(db, avatar.id);
	return { avatar, blocker };
};

export const actions: Actions = {
	default: async ({ request, locals, params }) => {
		const admin = requireAdmin(locals);
		const { db, stripe } = runtime();
		const avatar = await requireAvatar(db, params.id);
		const formData = await request.formData();
		const typedName = formData.get('avatarName');
		const values = { avatarName: typeof typedName === 'string' ? typedName : '' };

		const form = parseForm(renameForm, formData);
		if (!form.ok) return fail(400, { values, errors: form.errors });

		const name = form.data.avatarName;
		const newName = `${name.firstName} ${name.lastName}`;
		try {
			await transaction(
				db,
				async (connection) => {
					const old = await renameAccount(connection, avatar.id, name);
					await recordAction(connection, {
						admin,
						kind: 'avatar.rename',
						target: { id: avatar.id, name: newName },
						details: { from: `${old.firstName} ${old.lastName}`, to: newName }
					});
				},
				NAME_LOCK
			);
		} catch (error) {
			if (error instanceof NameTakenError) {
				return fail(409, { values, errors: fieldError(renameForm, 'avatarName', 'name_taken') });
			}
			if (error instanceof NameChangeRefusedError) {
				if (error.reason === 'name_unchanged') {
					return fail(400, {
						values,
						errors: fieldError(renameForm, 'avatarName', 'name_unchanged')
					});
				}
				return fail(409, { values, error: error.reason });
			}
			throw error;
		}

		await tellSimulator(['reset user cache']);
		const customerId = stripe ? await getCustomerId(db, avatar.id) : null;
		if (stripe && customerId) {
			// The name is changed either way: a failure only leaves the old one at Stripe.
			await renameCustomer(stripe, customerId, name).catch((error: unknown) => {
				console.error(`[avatars] Stripe customer ${customerId} was not renamed`, error);
			});
		}
		redirect(303, `/users/${avatar.id}?done=renamed`);
	}
};
