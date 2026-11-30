import type { AddressInfo } from 'node:net';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BalanceMismatchError, forfeitBalance } from '../../src/lib/server/money/balance.ts';
import { MoneyServerRefusedError, type MoneyServer } from 'shared/server/money-server';
import { createAccount } from 'shared/server/opensim/accounts';
import { startMoneyServer } from 'shared/testing/money-server';
import { STRONG_PASSWORD, uniqueName, useDatabase } from './support.ts';

const SYSTEM_ID = '00000000-0000-0000-0000-000000000000';

describe('the currency an avatar gives up with its account', () => {
	const { db, root, config } = useDatabase();
	let pool: mysql.Pool;
	let close: () => void;
	let server: MoneyServer;

	beforeAll(async () => {
		pool = mysql.createPool({
			host: config.host,
			port: config.port,
			database: config.database,
			user: 'root',
			password: config.rootPassword
		});
		const pretend = await startMoneyServer(pool, 0, 'test-key');
		close = () => pretend.close();
		const { port } = pretend.address() as AddressInfo;
		server = { url: `http://127.0.0.1:${port}/`, scriptKey: 'test-key' };
	});

	afterAll(async () => {
		close();
		await pool.end();
	});

	/** An avatar the Money Server knows, with that much currency. */
	async function avatarWith(balance: number): Promise<string> {
		const { id } = await createAccount(db, { ...uniqueName(), password: STRONG_PASSWORD });
		await (
			await root()
		).query('INSERT INTO balances (user, balance, status, type) VALUES (?, ?, 0, 0)', [
			id,
			balance
		]);
		return id;
	}

	async function balanceOf(id: string): Promise<number | undefined> {
		const [rows] = await (
			await root()
		).query<RowDataPacket[]>('SELECT balance FROM balances WHERE user = ?', [id]);
		return rows[0]?.balance as number | undefined;
	}

	it('asks nothing of an avatar without currency', async () => {
		const { id: unknown } = await createAccount(db, {
			...uniqueName(),
			password: STRONG_PASSWORD
		});
		const empty = await avatarWith(0);

		await expect(forfeitBalance(db, server, unknown, undefined)).resolves.toBeUndefined();
		await expect(forfeitBalance(db, server, empty, undefined)).resolves.toBeUndefined();
	});

	it.each([undefined, '', '1199', '12000', '1 200', '1200.0', 'all'])(
		'keeps the currency when %j is typed for a balance of 1200',
		async (typed) => {
			const id = await avatarWith(1200);

			await expect(forfeitBalance(db, server, id, typed)).rejects.toBeInstanceOf(
				BalanceMismatchError
			);
			expect(await balanceOf(id)).toBe(1200);
		}
	);

	it('takes the whole balance back to the grid once the exact amount is typed', async () => {
		const id = await avatarWith(1200);

		await forfeitBalance(db, server, id, ' 1200 ');

		expect(await balanceOf(id)).toBe(0);
		const [moves] = await (
			await root()
		).query<RowDataPacket[]>(
			'SELECT receiver, amount, type, description FROM transactions WHERE sender = ?',
			[id]
		);
		expect(moves).toEqual([
			{ receiver: SYSTEM_ID, amount: 1200, type: 5001, description: 'Account deleted' }
		]);
	});

	it('keeps the currency when the Money Server refuses', async () => {
		const id = await avatarWith(300);
		const wrongKey = { ...server, scriptKey: 'another-key' };

		await expect(forfeitBalance(db, wrongKey, id, '300')).rejects.toBeInstanceOf(
			MoneyServerRefusedError
		);
		expect(await balanceOf(id)).toBe(300);
	});
});
