import { fail, redirect } from '@sveltejs/kit';
import { transaction } from 'shared/server/db';
import { fieldError, newAccountForm } from 'shared/server/forms';
import { parseForm } from '#lib/server/forms.js';
import { insertAccount, NAME_LOCK, NameTakenError } from 'shared/server/opensim/accounts';
import { recordAction } from '#lib/server/audit.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = ({ locals }) => {
	requireAdmin(locals);
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const admin = requireAdmin(locals);
		const formData = await request.formData();
		const typedName = formData.get('avatarName');
		const values = { avatarName: typeof typedName === 'string' ? typedName : '' };

		const form = parseForm(newAccountForm, formData);
		if (!form.ok) return fail(400, { values, errors: form.errors });

		const { firstName, lastName } = form.data.avatarName;
		let id: string;
		try {
			id = await transaction(
				runtime().db,
				async (connection) => {
					const account = await insertAccount(connection, {
						firstName,
						lastName,
						password: form.data.password
					});
					await recordAction(connection, {
						admin,
						kind: 'avatar.create',
						target: { id: account.id, name: `${firstName} ${lastName}` }
					});
					return account.id;
				},
				NAME_LOCK
			);
		} catch (error) {
			if (error instanceof NameTakenError) {
				return fail(409, {
					values,
					errors: fieldError(newAccountForm, 'avatarName', 'name_taken')
				});
			}
			throw error;
		}
		redirect(303, `/users/${id}?done=created`);
	}
};
