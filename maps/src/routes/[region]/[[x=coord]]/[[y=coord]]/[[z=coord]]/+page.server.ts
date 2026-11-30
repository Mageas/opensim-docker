import { error } from '@sveltejs/kit';
import { countAvatarsByRegion, currentRegions, findRegion } from 'shared/server/regions';
import { cachedRegionStats } from '#lib/server/simulator.js';
import { runtime } from '#lib/server/runtime.js';
import { DEFAULT_Z, viewerLink, type MapRegion, type Place } from '#lib/world.js';
import { CELL } from 'shared/grid';
import type { PageServerLoad } from './$types.js';

/** A place in a region, addressed as in Second Life's maps: /<region>/<x>/<y>/<z>. */
export const load: PageServerLoad = async ({ params }) => {
	const { db, grid, regionsDir, simulatorUrl } = runtime();
	const region = findRegion(await currentRegions(regionsDir), params.region);
	if (!region) error(404, 'Not found');

	const width = region.width * CELL;
	const height = region.height * CELL;
	// A point past the edge stays on it, as a viewer would put it.
	const within = (value: number | undefined, size: number) =>
		value === undefined ? size / 2 : Math.min(value, size - 1);
	const place: Place = {
		region: region.name,
		x: within(params.x, width),
		y: within(params.y, height),
		z: params.z ?? DEFAULT_Z
	};

	const [avatars, stats] = await Promise.all([
		countAvatarsByRegion(db),
		cachedRegionStats(simulatorUrl, region.id)
	]);
	const { id, ...shown } = region;
	return {
		place,
		region: { ...shown, avatars: avatars.get(id) ?? 0 } satisfies MapRegion,
		stats,
		viewerLink: viewerLink(grid.loginUri, place)
	};
};
