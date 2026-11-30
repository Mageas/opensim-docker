import { error, json } from '@sveltejs/kit';
import { countAvatarsByRegion, currentRegions, findRegion } from 'shared/server/regions';
import { runtime } from '#lib/server/runtime.js';
import { cachedRegionStats } from '#lib/server/simulator.js';
import type { RequestHandler } from './$types';

/** The live figures of one region, which its panel reads again every 10 s. */
export const GET: RequestHandler = async ({ params }) => {
	const { db, regionsDir, simulatorUrl } = runtime();
	const region = findRegion(await currentRegions(regionsDir), params.region);
	if (!region) error(404, 'Not found');

	const [avatars, stats] = await Promise.all([
		countAvatarsByRegion(db),
		cachedRegionStats(simulatorUrl, region.id)
	]);
	return json({ avatars: avatars.get(region.id) ?? 0, stats });
};
