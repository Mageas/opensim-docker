import { redirect } from '@sveltejs/kit';
import { regionPath } from '#lib/paths.js';
import { currentRegions, findRegion } from 'shared/server/regions';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ url }) => {
	// The search form, sent without JavaScript.
	const wanted = url.searchParams.get('region')?.trim();
	if (wanted) {
		const region = findRegion(await currentRegions(runtime().regionsDir), wanted);
		if (region) redirect(303, regionPath(region.name));
	}
	return { missing: wanted || null };
};
