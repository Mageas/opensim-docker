/**
 * Prepares the OpenSim database for the sites, as root, before they start: creates the
 * portal's tables (web_*) and its own MariaDB account, the maps' account, and the admin's
 * tables (admin_*) and account, each with only the privileges it needs. Safe to run on
 * every deploy.
 *
 *   node setup-db.ts
 *
 * Reads MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE, MYSQL_ROOT_PASSWORD, the portal's account
 * in MYSQL_USER and MYSQL_PASSWORD, the maps' account in MAPS_MYSQL_USER and
 * MAPS_MYSQL_PASSWORD, and the admin's in ADMIN_MYSQL_USER and ADMIN_MYSQL_PASSWORD, each
 * left out when blank.
 *
 * It imports nothing but mysql2: the images carry this one file, which Node runs as it is.
 */
import mysql from 'mysql2/promise';

/** user_id has the character set of UserAccounts.PrincipalID, which it joins on. */
const WEB_SESSIONS_TABLE = `
	CREATE TABLE IF NOT EXISTS web_sessions (
		id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
		user_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		created_at DATETIME NOT NULL,
		expires_at DATETIME NOT NULL,
		PRIMARY KEY (id),
		KEY user_id (user_id),
		KEY expires_at (expires_at)
	) ENGINE=InnoDB`;

/** One Stripe customer per avatar that saved a card; the card itself stays at Stripe. */
const WEB_CUSTOMERS_TABLE = `
	CREATE TABLE IF NOT EXISTS web_customers (
		user_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		customer_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
		payment_method_id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL,
		card_brand VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
		card_last4 CHAR(4) CHARACTER SET ascii COLLATE ascii_bin NULL,
		PRIMARY KEY (user_id)
	) ENGINE=InnoDB`;

/**
 * Currency purchases under their Stripe PaymentIntent id. Rows stay when the account is
 * deleted: they are the record of what was paid.
 */
const WEB_PURCHASES_TABLE = `
	CREATE TABLE IF NOT EXISTS web_purchases (
		id VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
		user_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		amount INT NOT NULL,
		price_cents INT NOT NULL,
		status ENUM('pending', 'crediting', 'credited', 'credit_failed', 'failed') NOT NULL,
		created_at DATETIME NOT NULL,
		updated_at DATETIME NOT NULL,
		PRIMARY KEY (id),
		KEY user_id (user_id),
		KEY status (status)
	) ENGINE=InnoDB`;

/**
 * Each name an avatar took on the portal, with the one it left. The last change sets the
 * date of the next one. Rows go with the account.
 */
const WEB_NAME_CHANGES_TABLE = `
	CREATE TABLE IF NOT EXISTS web_name_changes (
		id INT UNSIGNED NOT NULL AUTO_INCREMENT,
		user_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		old_first_name VARCHAR(64) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		old_last_name VARCHAR(64) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		new_first_name VARCHAR(64) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		new_last_name VARCHAR(64) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		changed_at DATETIME NOT NULL,
		PRIMARY KEY (id),
		KEY user_id (user_id, changed_at)
	) ENGINE=InnoDB`;

/**
 * The admin's sessions, kept apart from the portal's: shorter, and only for admins.
 * password_salt is auth.passwordSalt as it was at login, in its character set: a session
 * ends when the password changes.
 */
const ADMIN_SESSIONS_TABLE = `
	CREATE TABLE IF NOT EXISTS admin_sessions (
		id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
		user_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		created_at DATETIME NOT NULL,
		expires_at DATETIME NOT NULL,
		password_salt CHAR(32) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL DEFAULT '',
		PRIMARY KEY (id),
		KEY user_id (user_id),
		KEY expires_at (expires_at)
	) ENGINE=InnoDB`;

/** For a table made before the column: its sessions match no salt, so their admins log in again. */
const ADMIN_SESSIONS_PASSWORD_SALT = `
	ALTER TABLE admin_sessions ADD COLUMN IF NOT EXISTS
		password_salt CHAR(32) CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci NOT NULL DEFAULT ''
		AFTER expires_at`;

/**
 * What each admin changed, and on whom. Names are copied in, so that a row still reads once
 * either account is deleted: rows stay then.
 */
const ADMIN_ACTIONS_TABLE = `
	CREATE TABLE IF NOT EXISTS admin_actions (
		id INT UNSIGNED NOT NULL AUTO_INCREMENT,
		admin_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		admin_name VARCHAR(129) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		action VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
		target_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NULL,
		target_name VARCHAR(129) CHARACTER SET latin1 COLLATE latin1_swedish_ci NULL,
		details JSON NULL,
		created_at DATETIME NOT NULL,
		PRIMARY KEY (id),
		KEY created_at (created_at),
		KEY target_id (target_id)
	) ENGINE=InnoDB`;

/**
 * What creating and deleting an avatar touches beyond UserAccounts, for the portal and the
 * admin alike (server/opensim/accounts.ts). MariaDB needs SELECT on the columns a DELETE or
 * UPDATE filters on.
 */
const ACCOUNT_GRANTS: Record<string, string[]> = {
	auth: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
	inventoryfolders: ['SELECT', 'INSERT', 'DELETE'],
	inventoryitems: ['SELECT', 'INSERT', 'DELETE'],
	Avatars: ['SELECT', 'INSERT', 'DELETE'],
	GridUser: ['SELECT', 'DELETE'],
	estate_settings: ['SELECT'],
	tokens: ['SELECT', 'DELETE'],
	AgentPrefs: ['SELECT', 'DELETE'],
	Friends: ['SELECT', 'DELETE'],
	im_offline: ['SELECT', 'DELETE'],
	userprofile: ['SELECT', 'DELETE'],
	userdata: ['SELECT', 'DELETE'],
	usernotes: ['SELECT', 'DELETE'],
	userpicks: ['SELECT', 'DELETE'],
	usersettings: ['SELECT', 'DELETE'],
	classifieds: ['SELECT', 'DELETE'],
	os_groups_membership: ['SELECT', 'DELETE'],
	os_groups_rolemembership: ['SELECT', 'DELETE'],
	os_groups_principals: ['SELECT', 'DELETE'],
	os_groups_invites: ['SELECT', 'DELETE']
};

/** The portal creates, renames and deletes avatars, and keeps their sessions, cards and purchases. */
const GRANTS: Record<string, string[]> = {
	...ACCOUNT_GRANTS,
	UserAccounts: ['SELECT', 'INSERT', 'DELETE', 'UPDATE (FirstName, LastName)'],
	web_sessions: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
	web_customers: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
	web_purchases: ['SELECT', 'INSERT', 'UPDATE'],
	web_name_changes: ['SELECT', 'INSERT', 'DELETE']
};

/**
 * The maps count the avatars in each region: who is online and where, not who they are nor
 * where they live. With LOGIN_REQUIRED they also check that the portal session behind a
 * visitor's pass still runs: its id and expiry, not its account.
 */
const MAPS_GRANTS: Record<string, string[]> = {
	GridUser: ['SELECT (Online, LastRegionID)'],
	web_sessions: ['SELECT (id, expires_at)']
};

/**
 * The admin logs in with OpenSim's own accounts, counts who is online, shows each avatar
 * with its estates, purchases and names, creates, renames and deletes avatars as the portal
 * does, sets their passwords, e-mails and levels, and logs what it changes.
 */
const ADMIN_GRANTS: Record<string, string[]> = {
	...ACCOUNT_GRANTS,
	UserAccounts: ['SELECT', 'INSERT', 'DELETE', 'UPDATE (FirstName, LastName, Email, UserLevel)'],
	// The admin ends an avatar's portal sessions, without reading them.
	web_sessions: ['SELECT (user_id)', 'DELETE'],
	web_customers: ['SELECT', 'DELETE'],
	web_purchases: ['SELECT'],
	web_name_changes: ['SELECT', 'DELETE'],
	admin_sessions: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
	admin_actions: ['SELECT', 'INSERT']
};

/**
 * The Money Server's tables that a site reads: the portal the balance an avatar gives up
 * with its account, the admin the balances and the history. A grid without the money
 * service never creates them, so these are granted only when they exist.
 */
const MONEY_TABLES = {
	portal: ['balances'],
	admin: ['balances', 'transactions', 'userinfo']
};

/** The host part of the accounts: they connect over the Docker network. */
const HOST = '%';

const ER_NONEXISTING_GRANT = 1141;
const ER_NO_SUCH_TABLE = 1146;

export interface Account {
	user: string;
	password: string;
}

export interface SetupOptions extends Account {
	database: string;
	/** The maps' account, if the grid runs them. */
	maps?: Account;
	/** The admin's account, if the grid runs it. */
	admin?: Account;
}

/**
 * Throws if `user` already holds server-wide or database-wide privileges: the setup resets
 * this account's password, so pointing it at root or at OpenSim's own account would lock
 * them out.
 */
async function assertDedicatedAccount(connection: mysql.Connection, user: string): Promise<void> {
	let grants: string[];
	try {
		const [rows] = await connection.query<mysql.RowDataPacket[]>('SHOW GRANTS FOR ?@?', [
			user,
			HOST
		]);
		grants = rows.map((row) => String(Object.values(row)[0]));
	} catch (error) {
		if ((error as { errno?: number }).errno === ER_NONEXISTING_GRANT) return;
		throw error;
	}
	const broad = grants.find(
		(grant) => !grant.startsWith('GRANT USAGE ON *.*') && / ON (\*|`[^`]+`)\.\* TO /.test(grant)
	);
	if (broad) {
		throw new Error(
			`${user}@${HOST} has database-wide privileges: each app needs a MariaDB account of its own`
		);
	}
}

async function setupAccount(
	connection: mysql.Connection,
	database: string,
	{ user, password }: Account,
	grants: Record<string, string[]>
): Promise<void> {
	await connection.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [user, HOST, password]);
	await connection.query('ALTER USER ?@? IDENTIFIED BY ?', [user, HOST, password]);
	// GRANT only adds, so a running app never loses a privilege while this runs. A
	// privilege taken out of the grants needs a REVOKE by hand.
	try {
		for (const [table, privileges] of Object.entries(grants)) {
			await connection.query(`GRANT ${privileges.join(', ')} ON ??.?? TO ?@?`, [
				database,
				table,
				user,
				HOST
			]);
		}
	} catch (error) {
		if ((error as { errno?: number }).errno === ER_NO_SUCH_TABLE) {
			throw new Error(
				'OpenSim has not created its tables yet: start the simulator once, then run this again',
				{
					cause: error
				}
			);
		}
		throw error;
	}
}

export async function setupDatabase(
	connection: mysql.Connection,
	options: SetupOptions
): Promise<void> {
	const { database, maps, admin } = options;
	await assertDedicatedAccount(connection, options.user);
	if (maps) await assertDedicatedAccount(connection, maps.user);
	if (admin) await assertDedicatedAccount(connection, admin.user);

	await connection.query(`USE ??`, [database]);
	await connection.query(WEB_SESSIONS_TABLE);
	await connection.query(WEB_CUSTOMERS_TABLE);
	await connection.query(WEB_PURCHASES_TABLE);
	await connection.query(WEB_NAME_CHANGES_TABLE);
	if (admin) {
		await connection.query(ADMIN_SESSIONS_TABLE);
		await connection.query(ADMIN_SESSIONS_PASSWORD_SALT);
		await connection.query(ADMIN_ACTIONS_TABLE);
	}

	/** SELECT on those of `tables` that exist. */
	const moneyGrants = async (tables: string[]): Promise<Record<string, string[]>> => {
		const [rows] = await connection.query<mysql.RowDataPacket[]>(
			'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?)',
			[database, tables]
		);
		return Object.fromEntries(
			rows.map((row): [string, string[]] => [String(row.name), ['SELECT']])
		);
	};

	await setupAccount(connection, database, options, {
		...GRANTS,
		...(await moneyGrants(MONEY_TABLES.portal))
	});
	if (maps) await setupAccount(connection, database, maps, MAPS_GRANTS);
	if (admin) {
		await setupAccount(connection, database, admin, {
			...ADMIN_GRANTS,
			...(await moneyGrants(MONEY_TABLES.admin))
		});
	}
}

function requireEnv(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`${name} is not set`);
	return value;
}

if (import.meta.main) {
	const database = requireEnv('MYSQL_DATABASE');
	const user = requireEnv('MYSQL_USER');
	const connection = await mysql.createConnection({
		host: requireEnv('MYSQL_HOST'),
		port: Number(process.env.MYSQL_PORT ?? 3306),
		user: 'root',
		password: requireEnv('MYSQL_ROOT_PASSWORD')
	});
	try {
		const mapsUser = process.env.MAPS_MYSQL_USER;
		const maps = mapsUser
			? { user: mapsUser, password: requireEnv('MAPS_MYSQL_PASSWORD') }
			: undefined;
		const adminUser = process.env.ADMIN_MYSQL_USER;
		const admin = adminUser
			? { user: adminUser, password: requireEnv('ADMIN_MYSQL_PASSWORD') }
			: undefined;
		await setupDatabase(connection, {
			database,
			user,
			password: requireEnv('MYSQL_PASSWORD'),
			maps,
			admin
		});
		const users = [user, mapsUser, adminUser].filter((name): name is string => !!name);
		const list = new Intl.ListFormat('en', { type: 'conjunction' }).format(users);
		console.log(`[setup-db] ${list} ready on ${database}`);
	} finally {
		await connection.end();
	}
}
