import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { readSigned } from 'shared/pass';
import { deletePassCookie, readPassCookie, sessionEnd } from '#lib/server/pass.js';
import { readRegions } from 'shared/server/regions';
import { configure, runtime } from '#lib/server/runtime.js';
import { logError, secureHeaders } from 'shared/server/hooks';

export const init: ServerInit = async () => {
	configure();
	// Fails the start, rather than the first request, when the database is out of reach.
	await runtime().db.query('SELECT 1');
	// Likewise when the regions volume is not mounted.
	const { regionsDir } = runtime();
	await readRegions(regionsDir).catch((error: unknown) => {
		throw new Error(`REGIONS_DIR ${regionsDir} cannot be read`, { cause: error });
	});
};

/** Routes open to all even with LOGIN_REQUIRED: the container's check and the way in. */
const OPEN_PATHS = new Set(['/api/health', '/api/pass']);

/**
 * With LOGIN_REQUIRED, a visitor without a pass of a running portal session goes to the
 * portal for one; tiles and figures answer 401, as an image or a fetch cannot follow.
 */
const requirePass: Handle = async ({ event, resolve }) => {
	const { db, grid, passSecret } = runtime();
	if (!passSecret || OPEN_PATHS.has(event.url.pathname)) return resolve(event);

	const sid = readSigned(readPassCookie(event.cookies), 'pass', passSecret);
	if (sid && (await sessionEnd(db, sid))) return resolve(event);

	deletePassCookie(event.cookies);
	if (event.url.pathname.startsWith('/api/'))
		return new Response('Log in to the portal to see the map\n', { status: 401 });
	const portal = new URL('/maps/pass', grid.portalUrl);
	portal.searchParams.set('to', event.url.pathname + event.url.search);
	return new Response(null, { status: 303, headers: { Location: portal.href } });
};

export const handle: Handle = sequence(
	secureHeaders({
		lang: baseLocale,
		// The avatar counts change all the time. Map tiles set their own.
		cacheControl: () => (runtime().passSecret ? 'no-store' : 'no-cache')
	}),
	requirePass
);

export const handleError = logError;
