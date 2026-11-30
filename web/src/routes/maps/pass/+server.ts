import { error, redirect } from '@sveltejs/kit';
import { localPath } from 'shared/paths';
import { signTicket } from '#lib/server/maps-pass.js';
import { runtime } from '#lib/server/runtime.js';
import type { RequestHandler } from './$types';

/**
 * A map that needs a login sends its visitors here. A logged-in visitor goes back with a
 * ticket for this session; the others log in first, then come back here.
 */
export const GET: RequestHandler = ({ locals, url }) => {
	const { mapsUrl, mapsPassSecret } = runtime();
	if (!mapsUrl || !mapsPassSecret) error(404, 'Not found');
	if (!locals.session)
		redirect(303, `/login?next=${encodeURIComponent(url.pathname + url.search)}`);

	const target = new URL('/api/pass', mapsUrl);
	target.searchParams.set('ticket', signTicket(locals.session.id, mapsPassSecret));
	// Only a page of the map: anything else gives the whole map.
	target.searchParams.set('to', localPath(url.searchParams.get('to'), mapsUrl) ?? '/');
	redirect(303, target, { external: [target.origin] });
};
