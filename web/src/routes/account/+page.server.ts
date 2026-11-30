import { redirect } from '@sveltejs/kit';
import { requireUser } from '#lib/server/guards.js';
import { getSavedCard } from '#lib/server/money/cards.js';
import { getAccountSummary, getNameChangeState } from 'shared/server/opensim/accounts';
import { runtime } from '#lib/server/runtime.js';
import type { PageServerLoad } from './$types.js';

const NOTICES = ['created', 'password', 'name'] as const;
type Notice = (typeof NOTICES)[number];

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = requireUser(locals);
	const { db, payments } = runtime();
	const account = await getAccountSummary(db, user.id);
	if (!account) redirect(303, '/login');

	const done = url.searchParams.get('done');
	const notice: Notice | null = NOTICES.find((value) => value === done) ?? null;
	const { nextChangeAt } = await getNameChangeState(db, user.id);
	const card = payments ? await getSavedCard(db, user.id) : null;
	return {
		account,
		notice,
		nextNameChangeAt: nextChangeAt,
		paymentsEnabled: payments !== null,
		card
	};
};
