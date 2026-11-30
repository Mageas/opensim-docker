import { error } from '@sveltejs/kit';
import { pageCount, readPage } from 'shared/pagination';
import { ACTIONS_PER_PAGE, readActions } from '#lib/server/actions.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAdmin(locals);
	const page = readPage(url.searchParams.get('page'));
	if (page === null) error(404, 'No such page');

	const { actions, total } = await readActions(runtime().db, page);
	const pages = pageCount(total, ACTIONS_PER_PAGE);
	if (page > pages) error(404, 'No such page');
	return { actions, page, pages };
};
