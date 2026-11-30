import { error, redirect } from '@sveltejs/kit';
import { readSigned } from 'shared/pass';
import { localPath } from 'shared/paths';
import { sessionEnd, setPassCookie } from '#lib/server/pass.js';
import { runtime } from '#lib/server/runtime.js';
import type { RequestHandler } from './$types';

/**
 * Where the portal sends a logged-in avatar back, with a ticket for its session: the map
 * keeps a pass of its own, then opens the page the avatar asked for.
 */
export const GET: RequestHandler = async ({ url, cookies }) => {
	const { db, passSecret } = runtime();
	if (!passSecret) error(404, 'Not found');
	const sid = readSigned(url.searchParams.get('ticket'), 'ticket', passSecret);
	const end = sid && (await sessionEnd(db, sid));
	// No loop back to the portal: a ticket it signed with another secret would fail again.
	if (!sid || !end) error(403, 'The pass from the portal is invalid or has expired');

	setPassCookie(cookies, sid, end, passSecret);
	redirect(303, localPath(url.searchParams.get('to'), url) ?? '/');
};
