import { error } from '@sveltejs/kit';
import { currentRegions, regionAt } from 'shared/server/regions';
import { runtime } from '#lib/server/runtime.js';
import { fetchTile } from '#lib/server/simulator.js';
import type { RequestHandler } from './$types';

/**
 * Map tiles, fetched from the simulator: it answers plain HTTP on its own host, which a
 * page served over HTTPS may not load images from. Only cells that hold a region, so no
 * visitor can keep the simulator's tile lock busy with made-up ones.
 */
export const GET: RequestHandler = async ({ params }) => {
	const { passSecret, regionsDir, simulatorUrl } = runtime();
	const match = /^(\d{1,5})-(\d{1,5})\.jpg$/.exec(params.tile);
	if (!match) error(404, 'Not found');
	const [x, y] = [Number(match[1]), Number(match[2])];
	if (!regionAt(await currentRegions(regionsDir), x, y)) error(404, 'Not found');

	const response = await fetchTile(simulatorUrl, x, y).catch(() => null);
	if (!response?.ok) error(502, 'The simulator did not send the tile');
	return new Response(response.body, {
		headers: {
			'Content-Type': 'image/jpeg',
			// The simulator draws tiles at startup. Behind a login, no shared cache may keep them.
			'Cache-Control': `${passSecret ? 'private' : 'public'}, max-age=3600`
		}
	});
};
