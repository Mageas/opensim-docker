import { countAvatarsByRegion, currentRegions } from 'shared/server/regions';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAdmin(locals);
	const { db, regions } = runtime();
	if (!regions) return { enabled: false as const };
	const [list, counts] = await Promise.all([currentRegions(regions.dir), countAvatarsByRegion(db)]);
	return {
		enabled: true as const,
		deleted: url.searchParams.get('done') === 'deleted',
		regions: list.map((region) => ({ ...region, avatars: counts.get(region.id) ?? 0 }))
	};
};
