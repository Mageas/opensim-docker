import { fail, redirect } from '@sveltejs/kit';
import { transaction } from 'shared/server/db';
import { fieldError, passwordContainsName } from 'shared/server/forms';
import { parseForm, setPasswordForm } from '#lib/server/forms.js';
import { changePassword } from 'shared/server/opensim/accounts';
import { recordAction } from '#lib/server/audit.js';
import { endPortalSessions, requireAvatar } from '#lib/server/avatars.js';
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

		const form = parseForm(setPasswordForm, await request.formData());
		if (!form.ok) return fail(400, { errors: form.errors });
		if (passwordContainsName(form.data.password, avatar)) {
			return fail(400, {
				errors: fieldError(setPasswordForm, 'password', 'password_contains_name')
			});
		}

		await transaction(db, async (connection) => {
			await changePassword(connection, avatar.id, form.data.password);
			// Whoever knew the old password is logged out of the portal, and of the admin by the
			// new salt; a viewer keeps its session.
			await endPortalSessions(connection, avatar.id);
			await recordAction(connection, {
				admin,
				kind: 'avatar.password',
				target: { id: avatar.id, name: `${avatar.firstName} ${avatar.lastName}` }
			});
		});
		redirect(303, `/users/${avatar.id}?done=password`);
	}
};
