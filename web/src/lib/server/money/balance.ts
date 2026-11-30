import type { Queryable } from 'shared/server/db';
import {
	getBalance,
	GIFT,
	SYSTEM_ID,
	transfer,
	type MoneyServer
} from 'shared/server/money-server';

/** The amount typed is not the balance, or currency arrived while it was taken back. */
export class BalanceMismatchError extends Error {
	constructor() {
		super('The amount typed is not the balance');
	}
}

/**
 * Before an avatar deletes its account, takes all its currency back to the grid: the Money
 * Server keeps balances by avatar id, and one left behind would belong to nobody. The
 * avatar types the exact amount first, so that it gives it up knowingly. An avatar without
 * currency has nothing to type.
 */
export async function forfeitBalance(
	db: Queryable,
	server: MoneyServer,
	userId: string,
	typed: string | undefined
): Promise<void> {
	const balance = (await getBalance(db, userId)) ?? 0;
	if (balance <= 0) return;
	if (typed?.trim() !== String(balance)) throw new BalanceMismatchError();

	await transfer(server, {
		senderId: userId,
		receiverId: SYSTEM_ID,
		amount: balance,
		type: GIFT,
		// The Money Server appends the date.
		description: 'Account deleted'
	});
	// Currency received meanwhile is a new balance, which the avatar confirms in its turn.
	if (((await getBalance(db, userId)) ?? 0) > 0) throw new BalanceMismatchError();
}
