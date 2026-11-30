import { fail, redirect } from '@sveltejs/kit';
import { currencyForm, parseForm } from '#lib/server/forms.js';
import { MoneyServerRefusedError } from 'shared/server/money-server';
import { requireAvatar } from '#lib/server/avatars.js';
import { requireAdmin } from '#lib/server/guards.js';
import { BalanceTooLowError, getTransactions, moveCurrency } from '#lib/server/money.js';
import { getBalance } from 'shared/server/money-server';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad, RequestEvent } from './$types.js';

const NOTICES = ['added', 'removed'] as const;
type Notice = (typeof NOTICES)[number];

export const load: PageServerLoad = async ({ locals, params, url }) => {
	requireAdmin(locals);
	const { db, moneyServer } = runtime();
	const avatar = await requireAvatar(db, params.id);
	if (!moneyServer) return { avatar, enabled: false as const };

	const done = url.searchParams.get('done');
	const notice: Notice | null = NOTICES.find((value) => value === done) ?? null;
	const [balance, transactions] = await Promise.all([
		getBalance(db, avatar.id),
		getTransactions(db, avatar.id)
	]);
	return { avatar, enabled: true as const, balance, transactions, notice };
};

async function move(event: RequestEvent, direction: 'add' | 'remove') {
	const admin = requireAdmin(event.locals);
	const { db, moneyServer } = runtime();
	const avatar = await requireAvatar(db, event.params.id);
	if (!moneyServer) return fail(404, { direction, error: 'money_refused' as const });

	const formData = await event.request.formData();
	const typedReason = formData.get('reason');
	const values = { reason: typeof typedReason === 'string' ? typedReason : '' };
	const form = parseForm(currencyForm, formData);
	if (!form.ok) return fail(400, { direction, values, errors: form.errors });

	try {
		await moveCurrency(db, moneyServer, {
			admin,
			avatar: { id: avatar.id, name: `${avatar.firstName} ${avatar.lastName}` },
			direction,
			...form.data
		});
	} catch (error) {
		if (error instanceof BalanceTooLowError) {
			return fail(409, { direction, values, error: 'balance_too_low' as const });
		}
		if (error instanceof MoneyServerRefusedError) {
			console.error(`[currency] ${avatar.id}`, error);
			return fail(502, { direction, values, error: 'money_refused' as const });
		}
		throw error;
	}
	redirect(303, `/users/${avatar.id}/currency?done=${direction === 'add' ? 'added' : 'removed'}`);
}

export const actions: Actions = {
	add: (event) => move(event, 'add'),
	remove: (event) => move(event, 'remove')
};
