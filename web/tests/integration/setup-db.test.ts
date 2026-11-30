import mysql from 'mysql2/promise';
import { describe, expect, it } from 'vitest';
import { setupDatabase } from 'shared/server/setup-db';
import { readMoneySchema, readOpenSimSchema } from 'shared/testing/opensim-schema';
import { connectAsRoot } from '../support/database.ts';
import { useDatabase } from './support.ts';

const ER_TABLEACCESS_DENIED = 1142;
const ER_COLUMNACCESS_DENIED = 1143;

describe('setup-db', () => {
	const { db, root, config } = useDatabase();

	it.each([
		'SELECT * FROM prims LIMIT 1',
		'SELECT * FROM assets LIMIT 1',
		'SELECT * FROM estate_managers LIMIT 1',
		'DELETE FROM regionsettings',
		'DROP TABLE web_sessions',
		'CREATE TABLE intruder (id INT)'
	])('keeps the portal account away from %s', async (sql) => {
		await expect(db.query(sql)).rejects.toMatchObject({ errno: ER_TABLEACCESS_DENIED });
	});

	it.each([
		"UPDATE UserAccounts SET UserLevel = 250 WHERE FirstName = 'nobody'",
		"UPDATE UserAccounts SET PrincipalID = 'x' WHERE FirstName = 'nobody'"
	])('lets the portal account rename and nothing more: %s', async (sql) => {
		await expect(db.query(sql)).rejects.toMatchObject({ errno: ER_COLUMNACCESS_DENIED });
	});

	it("lets the portal account read the Money Server's balances, and nothing more of its tables", async () => {
		await db.query('SELECT balance FROM balances LIMIT 1');
		for (const sql of [
			"UPDATE balances SET balance = 0 WHERE user = 'nobody'",
			'SELECT * FROM transactions LIMIT 1',
			'SELECT * FROM userinfo LIMIT 1'
		]) {
			await expect(db.query(sql)).rejects.toMatchObject({ errno: ER_TABLEACCESS_DENIED });
		}
	});

	it('runs again without harm and keeps the account usable', async () => {
		await setupDatabase(await root(), config);
		const [rows] = await db.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS n FROM web_sessions');
		expect(rows[0].n).toEqual(expect.any(Number));
	});

	it('refuses an account with database-wide privileges and leaves its grants alone', async () => {
		const connection = await root();
		await connection.query("CREATE USER IF NOT EXISTS 'broad'@'%' IDENTIFIED BY 'x'");
		await connection.query("GRANT ALL PRIVILEGES ON opensim.* TO 'broad'@'%'");

		await expect(
			setupDatabase(connection, { ...config, user: 'broad', password: 'y' })
		).rejects.toThrow(/database-wide privileges/);
		const [grants] = await connection.query<mysql.RowDataPacket[]>("SHOW GRANTS FOR 'broad'@'%'");
		expect(grants.map((row) => String(Object.values(row)[0])).join('\n')).toContain(
			'GRANT ALL PRIVILEGES ON `opensim`.*'
		);
	});

	it("gives the maps account the regions avatars are in and the sessions' expiry to read, and nothing else", async () => {
		const maps = { user: 'maps_test', password: 'maps-test' };
		await setupDatabase(await root(), { ...config, maps });
		const connection = await mysql.createConnection({
			host: config.host,
			port: config.port,
			database: config.database,
			...maps
		});
		try {
			await connection.query(
				"SELECT LastRegionID, COUNT(*) FROM GridUser WHERE Online = 'true' GROUP BY LastRegionID"
			);
			await connection.query('SELECT id, expires_at FROM web_sessions LIMIT 1');
			for (const sql of [
				'SELECT * FROM UserAccounts LIMIT 1',
				"DELETE FROM GridUser WHERE UserID = 'nobody'",
				"DELETE FROM web_sessions WHERE id = 'nobody'"
			]) {
				await expect(connection.query(sql)).rejects.toMatchObject({
					errno: ER_TABLEACCESS_DENIED
				});
			}
			// The account a session belongs to stays out of reach, and so does who is where.
			for (const sql of [
				'SELECT user_id FROM web_sessions LIMIT 1',
				'SELECT UserID, LastPosition FROM GridUser LIMIT 1'
			]) {
				await expect(connection.query(sql)).rejects.toMatchObject({
					errno: ER_COLUMNACCESS_DENIED
				});
			}
		} finally {
			await connection.end();
		}
	});

	it('gives the admin account its tables and what its pages need, and nothing more', async () => {
		const admin = { user: 'admin_test', password: 'admin-test' };
		await setupDatabase(await root(), { ...config, admin });
		const connection = await mysql.createConnection({
			host: config.host,
			port: config.port,
			database: config.database,
			...admin
		});
		try {
			await connection.query('SELECT PrincipalID, UserLevel FROM UserAccounts LIMIT 1');
			await connection.query('SELECT passwordHash, passwordSalt FROM auth LIMIT 1');
			await connection.query("SELECT COUNT(*) FROM GridUser WHERE Online = 'true'");
			await connection.query("DELETE FROM admin_sessions WHERE id = 'nobody'");
			await connection.query('SELECT * FROM admin_actions LIMIT 1');
			await connection.query(
				"UPDATE UserAccounts SET FirstName = FirstName WHERE PrincipalID = 'nobody'"
			);
			await expect(
				connection.query("UPDATE UserAccounts SET PrincipalID = 'x' WHERE PrincipalID = 'nobody'")
			).rejects.toMatchObject({ errno: ER_COLUMNACCESS_DENIED });
			await connection.query("DELETE FROM web_sessions WHERE user_id = 'nobody'");
			// The tokens' hashes stay out of reach.
			await expect(connection.query('SELECT id FROM web_sessions LIMIT 1')).rejects.toMatchObject({
				errno: ER_COLUMNACCESS_DENIED
			});
		} finally {
			await connection.end();
		}
	});

	it("grants the Money Server's tables only once they exist", async () => {
		// A grid of its own, as before the money service first starts: no table of its own yet.
		const database = 'opensim_without_money';
		const portal = { user: 'web_money', password: 'web-money' };
		const admin = { user: 'admin_money', password: 'admin-money' };
		const grid = await connectAsRoot(
			{ ...config, database: 'mysql' },
			{ multipleStatements: true }
		);
		const connect = (account: { user: string; password: string }) =>
			mysql.createConnection({ host: config.host, port: config.port, database, ...account });
		try {
			await grid.query(`CREATE DATABASE ${database}`);
			await grid.query(`USE ${database}`);
			await grid.query(await readOpenSimSchema());

			await setupDatabase(grid, { database, ...portal, admin });
			for (const account of [portal, admin]) {
				const before = await connect(account);
				try {
					await expect(before.query('SELECT 1 FROM balances LIMIT 1')).rejects.toMatchObject({
						errno: ER_TABLEACCESS_DENIED
					});
				} finally {
					await before.end();
				}
			}

			await grid.query(await readMoneySchema());
			await setupDatabase(grid, { database, ...portal, admin });
			for (const account of [portal, admin]) {
				const after = await connect(account);
				try {
					await after.query('SELECT user, balance FROM balances LIMIT 1');
					await expect(
						after.query("UPDATE balances SET balance = 1 WHERE user = 'nobody'")
					).rejects.toMatchObject({ errno: ER_TABLEACCESS_DENIED });
				} finally {
					await after.end();
				}
			}
		} finally {
			await grid.query(`DROP DATABASE IF EXISTS ${database}`);
			await grid.end();
		}
	});

	it('refuses root, as the portal, the maps or the admin', async () => {
		await expect(
			setupDatabase(await root(), { ...config, user: 'root', password: 'y' })
		).rejects.toThrow(/database-wide privileges/);
		await expect(
			setupDatabase(await root(), { ...config, maps: { user: 'root', password: 'y' } })
		).rejects.toThrow(/database-wide privileges/);
		await expect(
			setupDatabase(await root(), { ...config, admin: { user: 'root', password: 'y' } })
		).rejects.toThrow(/database-wide privileges/);
	});
});
