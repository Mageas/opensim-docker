import { countAvatarsByRegion, currentRegions } from 'shared/server/regions';
import { runtime } from '#lib/server/runtime.js';
import type { MapRegion } from '#lib/world.js';
import type { LayoutServerLoad } from './$types.js';

/** Every page draws the whole map: picking a place on it keeps this data. */
export const load: LayoutServerLoad = async () => {
	const { db, grid, regionsDir } = runtime();
	const [regions, avatars] = await Promise.all([
		currentRegions(regionsDir),
		countAvatarsByRegion(db)
	]);
	return {
		grid,
		regions: regions.map(({ id, ...region }): MapRegion => ({
			...region,
			avatars: avatars.get(id) ?? 0
		}))
	};
};
