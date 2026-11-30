import { fail, redirect } from '@sveltejs/kit';
import { transaction } from 'shared/server/db';
import { levelForm, parseForm } from '#lib/server/forms.js';
import { BANNED_LEVEL } from '#lib/levels.js';
import { recordAction } from '#lib/server/audit.js';
import { endPortalSessions, requireAvatar } from '#lib/server/avatars.js';
import { kickCommand, tellSimulator } from '#lib/server/regions.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals, params }) => {
	const admin = requireAdmin(locals);
	const avatar = await requireAvatar(runtime().db, params.id);
	return { avatar, own: avatar.id === admin.id, remoteAdmin: !!runtime().regions };
};

export const actions: Actions = {
	default: async ({ request, locals, params }) => {
		const admin = requireAdmin(locals);
		const { db } = runtime();
		const avatar = await requireAvatar(db, params.id);
		// So the grid always keeps an admin: the last one cannot step down alone.
		if (avatar.id === admin.id) return fail(403, { own: true });

		const form = parseForm(levelForm, await request.formData());
		if (!form.ok) return fail(400, { errors: form.errors });
		const level = form.data.level;

		if (level !== avatar.level) {
			await transaction(db, async (connection) => {
				await connection.execute(
					'UPDATE UserAccounts SET UserLevel = :level WHERE PrincipalID = :id',
					{
						level,
						id: avatar.id
					}
				);
				// The portal does not read the level again for a session it already has.
				if (level <= BANNED_LEVEL) await endPortalSessions(connection, avatar.id);
				await recordAction(connection, {
					admin,
					kind: 'avatar.level',
					target: { id: avatar.id, name: `${avatar.firstName} ${avatar.lastName}` },
					details: { from: avatar.level, to: level }
				});
			});
			await tellSimulator([
				'reset user cache',
				...(level <= BANNED_LEVEL
					? [
							kickCommand(
								`${avatar.firstName} ${avatar.lastName}`,
								'You are banned from this grid.'
							)
						]
					: [])
			]);
		}
		redirect(303, `/users/${avatar.id}?done=level`);
	}
};
