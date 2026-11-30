import { redirect } from '@sveltejs/kit';
import type { SessionUser } from 'shared/server/sessions';

/**
 * The logged-in admin, or a redirect to the login page. Every load and action calls it: a
 * guard in a layout would not cover form actions.
 */
export function requireAdmin(locals: App.Locals): SessionUser {
	if (!locals.admin) redirect(303, '/login');
	return locals.admin;
}
