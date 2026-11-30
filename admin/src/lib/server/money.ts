import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from 'shared/server/db';
import {
	getBalance,
	GIFT,
	SYSTEM_ID,
	transfer,
	type MoneyServer
} from 'shared/server/money-server';
import type { SessionUser } from 'shared/server/sessions';
import { recordAction } from './audit.js';

/** Status.SUCCESS_STATUS in the Money Server's transactions table. */
const SUCCESS = 0;

export interface CurrencyMove {
	id: string;
	/** Positive when the avatar received it, negative when it gave it. */
	amount: number;
	/** The other side, null for the grid itself (the Money Server's system account). */
	otherName: string | null;
	otherKnown: boolean;
	type: number;
	description: string;
	at: Date;
}

interface MoveRow extends RowDataPacket {
	UUID: string;
	sender: string;
	receiver: string;
	amount: number;
	type: number;
	time: number;
	description: string | null;
	FirstName: string | null;
	LastName: string | null;
}

/** The avatar's last 50 transfers that went through, newest first. */
export async function getTransactions(db: Queryable, userId: string): Promise<CurrencyMove[]> {
	const [rows] = await db.execute<MoveRow[]>(
		`SELECT t.UUID, t.sender, t.receiver, t.amount, t.type, t.time, t.description,
		        other.FirstName, other.LastName
		 FROM transactions t
		 LEFT JOIN UserAccounts other
		   ON other.PrincipalID = IF(t.sender = :userId, t.receiver, t.sender)
		 WHERE (t.sender = :userId OR t.receiver = :userId) AND t.status = :success
		 ORDER BY t.time DESC
		 LIMIT 50`,
		{ userId, success: SUCCESS }
	);
	return rows.map((row) => {
		const received = row.receiver === userId;
		const other = received ? row.sender : row.receiver;
		return {
			id: row.UUID,
			amount: received ? row.amount : -row.amount,
			otherName: row.FirstName && row.LastName ? `${row.FirstName} ${row.LastName}` : null,
			otherKnown: other !== SYSTEM_ID,
			type: row.type,
			description: row.description ?? '',
			at: new Date(row.time * 1000)
		};
	});
}

export class BalanceTooLowError extends Error {
	constructor() {
		super('The avatar has less currency than the amount to remove');
	}
}

/**
 * Gives currency to an avatar from the grid, or takes some back, through the Money Server,
 * which pushes the new balance to the avatar's viewer. The log row comes once the Money
 * Server has answered: the move is its own transaction, which this one cannot hold.
 */
export async function moveCurrency(
	db: Queryable,
	server: MoneyServer,
	move: {
		admin: SessionUser;
		avatar: { id: string; name: string };
		direction: 'add' | 'remove';
		amount: number;
		reason: string;
	}
): Promise<void> {
	const { admin, avatar, direction, amount, reason } = move;
	const before = await getBalance(db, avatar.id);
	if (before === null) throw new Error(`The Money Server has no balance for ${avatar.id}`);
	// The Money Server refuses it too, without saying why: checked here for a clear answer.
	if (direction === 'remove' && before < amount) throw new BalanceTooLowError();

	await transfer(server, {
		senderId: direction === 'add' ? SYSTEM_ID : avatar.id,
		receiverId: direction === 'add' ? avatar.id : SYSTEM_ID,
		amount,
		type: GIFT,
		// The Money Server appends the date, within its VARCHAR(255).
		description: `Admin: ${reason}`
	});
	const after = (await getBalance(db, avatar.id)) ?? before;
	await recordAction(db, {
		admin,
		kind: direction === 'add' ? 'currency.add' : 'currency.remove',
		target: avatar,
		details: { amount, reason, before, after }
	});
}
