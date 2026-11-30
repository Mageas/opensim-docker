import { gridCounts } from '#lib/server/grid.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	return { counts: await gridCounts(runtime().db) };
};
