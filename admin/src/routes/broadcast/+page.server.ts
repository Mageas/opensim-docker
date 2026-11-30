import { fail, redirect } from '@sveltejs/kit';
import { messageForm, parseForm } from '#lib/server/forms.js';
import { broadcast, RemoteAdminError } from 'shared/server/remote-admin';
import { recordAction } from '#lib/server/audit.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export const load: PageServerLoad = ({ locals, url }) => {
	requireAdmin(locals);
	return { enabled: !!runtime().regions, sent: url.searchParams.get('done') === 'sent' };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const admin = requireAdmin(locals);
		const { db, regions } = runtime();
		if (!regions) return fail(404, { error: 'remote_admin_failed' as const });
		const form = parseForm(messageForm, await request.formData());
		if (!form.ok) return fail(400, { errors: form.errors });
		try {
			await broadcast(regions.remoteAdmin, form.data.message);
		} catch (cause) {
			if (cause instanceof RemoteAdminError) {
				console.error('[broadcast]', cause);
				return fail(502, { error: 'remote_admin_failed' as const });
			}
			throw cause;
		}
		await recordAction(db, {
			admin,
			kind: 'grid.message',
			details: { message: form.data.message }
		});
		redirect(303, '/broadcast?done=sent');
	}
};
