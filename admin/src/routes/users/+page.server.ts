import { error } from '@sveltejs/kit';
import { pageCount, readPage } from 'shared/pagination';
import { AVATARS_PER_PAGE, searchAvatars } from '#lib/server/avatars.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

/** The longest name OpenSim stores: two parts of 64 characters and the space between. */
const QUERY_MAX_LENGTH = 129;

export const load: PageServerLoad = async ({ locals, url }) => {
	requireAdmin(locals);
	const query = (url.searchParams.get('q') ?? '').trim().slice(0, QUERY_MAX_LENGTH);
	const page = readPage(url.searchParams.get('page'));
	if (page === null) error(404, 'No such page');

	const { db, moneyServer } = runtime();
	const { avatars, total } = await searchAvatars(db, query, page, !!moneyServer);
	const pages = pageCount(total, AVATARS_PER_PAGE);
	if (page > pages) error(404, 'No such page');
	return {
		query,
		avatars,
		total,
		page,
		pages,
		moneyEnabled: !!moneyServer,
		deleted: url.searchParams.get('done') === 'deleted'
	};
};
