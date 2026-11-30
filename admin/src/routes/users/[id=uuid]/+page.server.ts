import { getNameChanges, getPurchases, requireAvatar } from '#lib/server/avatars.js';
import { getBalance } from 'shared/server/money-server';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

const NOTICES = ['created', 'renamed', 'password', 'email', 'level'] as const;
type Notice = (typeof NOTICES)[number];

export const load: PageServerLoad = async ({ locals, params, url }) => {
	requireAdmin(locals);
	const { db, moneyServer } = runtime();
	const avatar = await requireAvatar(db, params.id);
	const [purchases, names, balance] = await Promise.all([
		getPurchases(db, avatar.id),
		getNameChanges(db, avatar.id),
		moneyServer ? getBalance(db, avatar.id) : null
	]);
	const done = url.searchParams.get('done');
	const notice: Notice | null = NOTICES.find((value) => value === done) ?? null;
	return { avatar, purchases, names, notice, moneyEnabled: !!moneyServer, balance };
};
