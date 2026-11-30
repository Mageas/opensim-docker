import { fail, redirect } from '@sveltejs/kit';
import { transaction } from 'shared/server/db';
import { emailForm, parseForm } from '#lib/server/forms.js';
import { recordAction } from '#lib/server/audit.js';
import { requireAvatar } from '#lib/server/avatars.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals);
	return { avatar: await requireAvatar(runtime().db, params.id) };
};

export const actions: Actions = {
	default: async ({ request, locals, params }) => {
		const admin = requireAdmin(locals);
		const { db } = runtime();
		const avatar = await requireAvatar(db, params.id);
		const formData = await request.formData();
		const typed = formData.get('email');
		const values = { email: typeof typed === 'string' ? typed : '' };

		const form = parseForm(emailForm, formData);
		if (!form.ok) return fail(400, { values, errors: form.errors });

		await transaction(db, async (connection) => {
			await connection.execute('UPDATE UserAccounts SET Email = :email WHERE PrincipalID = :id', {
				email: form.data.email,
				id: avatar.id
			});
			await recordAction(connection, {
				admin,
				kind: 'avatar.email',
				target: { id: avatar.id, name: `${avatar.firstName} ${avatar.lastName}` }
			});
		});
		redirect(303, `/users/${avatar.id}?done=email`);
	}
};
