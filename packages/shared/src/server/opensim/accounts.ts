import type { RowDataPacket } from 'mysql2/promise';
import { transaction, type Connection, type Db, type Queryable } from '../db.js';
import { buildNewAccount } from './new-account.js';
import {
	DECOY_PASSWORD_HASH,
	hashPassword,
	verifyPassword,
	type PasswordHash
} from './password.js';

/**
 * Accounts are OpenSim's own rows in its database: the simulator reads them at each viewer
 * login, so a change made here applies to the grid at once. Names are compared the way
 * OpenSim compares them, through the case-insensitive collation of UserAccounts.
 */

export class NameTakenError extends Error {
	constructor() {
		super('An account already has this name');
	}
}

export type DeletionBlocker = 'account_online' | 'account_estate_owner' | 'account_privileged';

export class DeletionBlockedError extends Error {
	constructor(readonly blocker: DeletionBlocker) {
		super(`Account deletion refused: ${blocker}`);
	}
}

export type NameChangeRefusal =
	'account_online' | 'name_change_estate_owner' | 'name_change_too_soon' | 'name_unchanged';

export class NameChangeRefusedError extends Error {
	constructor(readonly reason: NameChangeRefusal) {
		super(`Name change refused: ${reason}`);
	}
}

export interface NameChangeState {
	blocker: 'account_online' | 'name_change_estate_owner' | null;
	/** The first moment the name may change again, or null when it may change now. */
	nextChangeAt: Date | null;
}

export interface AccountSummary {
	id: string;
	firstName: string;
	lastName: string;
	createdAt: Date | null;
	lastLoginAt: Date | null;
	online: boolean;
}

export type AuthenticationResult =
	| { ok: true; user: { id: string; firstName: string; lastName: string; level: number } }
	| { ok: false; reason: 'credentials_invalid' | 'account_disabled' };

interface PasswordRow extends RowDataPacket {
	passwordHash: string | null;
	passwordSalt: string | null;
}

interface LoginRow extends PasswordRow {
	PrincipalID: string;
	FirstName: string;
	LastName: string;
	UserLevel: number;
}

interface SummaryRow extends RowDataPacket {
	PrincipalID: string;
	FirstName: string;
	LastName: string;
	Created: number | null;
	Online: string | null;
	Login: string | null;
}

interface NameChangeRow extends RowDataPacket {
	FirstName: string;
	LastName: string;
	online: number;
	estateOwner: number;
	nextChangeAt: Date | null;
}

interface BlockerRow extends RowDataPacket {
	UserLevel: number;
	online: number;
	estateOwner: number;
}

/** The stored hash, or null when the account has none. Callers then check the decoy, so every check costs the same. */
function storedHash(row: PasswordRow | undefined): PasswordHash | null {
	return row?.passwordHash && row.passwordSalt
		? { hash: row.passwordHash, salt: row.passwordSalt }
		: null;
}

/** OpenSim keeps times as Unix seconds, 0 for never. */
export function fromUnixSeconds(value: number | string | null): Date | null {
	const seconds = Number(value);
	return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : null;
}

/**
 * The account a typed name logs in to, if any. UserAccounts compares names without case or
 * accents, so one account answers to many spellings: attempts are counted on the account.
 */
export async function findAccountId(
	db: Queryable,
	firstName: string,
	lastName: string
): Promise<string | null> {
	const [rows] = await db.execute<(RowDataPacket & { PrincipalID: string })[]>(
		'SELECT PrincipalID FROM UserAccounts WHERE FirstName = :firstName AND LastName = :lastName LIMIT 1',
		{ firstName, lastName }
	);
	return rows[0]?.PrincipalID ?? null;
}

export async function authenticate(
	db: Queryable,
	firstName: string,
	lastName: string,
	password: string
): Promise<AuthenticationResult> {
	const [rows] = await db.execute<LoginRow[]>(
		`SELECT a.PrincipalID, a.FirstName, a.LastName, a.UserLevel, auth.passwordHash, auth.passwordSalt
		 FROM UserAccounts a
		 LEFT JOIN auth ON auth.UUID = a.PrincipalID
		 WHERE a.FirstName = :firstName AND a.LastName = :lastName
		 LIMIT 1`,
		{ firstName, lastName }
	);
	const row = rows[0];
	// Accounts without a password, such as the simulator's GRID SERVICES, cannot log in.
	const stored = storedHash(row);
	const matches = verifyPassword(password, stored ?? DECOY_PASSWORD_HASH);

	if (!row || !stored || !matches) return { ok: false, reason: 'credentials_invalid' };
	// Negative levels are OpenSim's way to bar an account from logging in.
	if (row.UserLevel < 0) return { ok: false, reason: 'account_disabled' };
	return {
		ok: true,
		user: {
			id: row.PrincipalID,
			firstName: row.FirstName,
			lastName: row.LastName,
			level: row.UserLevel
		}
	};
}

/**
 * UserAccounts has no unique key on names: whatever gives an account a name holds this lock,
 * so that two of them never take one name at once.
 */
export const NAME_LOCK = 'opensim_web_signup';

export interface NewAccountRequest {
	firstName: string;
	lastName: string;
	password: string;
}

/**
 * Writes an avatar's rows as the console's `create user` does, inside a transaction that
 * holds NAME_LOCK.
 */
export async function insertAccount(
	connection: Connection,
	input: NewAccountRequest,
	now = new Date()
): Promise<{ id: string; firstName: string; lastName: string }> {
	const rows = buildNewAccount({
		firstName: input.firstName,
		lastName: input.lastName,
		password: hashPassword(input.password),
		now: Math.floor(now.getTime() / 1000)
	});

	const [existing] = await connection.execute<RowDataPacket[]>(
		'SELECT 1 FROM UserAccounts WHERE FirstName = :FirstName AND LastName = :LastName LIMIT 1',
		{ FirstName: rows.account.FirstName, LastName: rows.account.LastName }
	);
	if (existing.length > 0) throw new NameTakenError();

	await insertRow(connection, 'UserAccounts', rows.account);
	await insertRow(connection, 'auth', rows.auth);
	for (const folder of rows.folders) await insertRow(connection, 'inventoryfolders', folder);
	for (const item of rows.items) await insertRow(connection, 'inventoryitems', item);
	for (const entry of rows.avatar) await insertRow(connection, 'Avatars', entry);

	return { id: rows.account.PrincipalID, firstName: input.firstName, lastName: input.lastName };
}

/** Creates an avatar as the console's `create user` does, in one transaction. */
export async function createAccount(
	db: Db,
	input: NewAccountRequest,
	now = new Date()
): Promise<{ id: string; firstName: string; lastName: string }> {
	return transaction(db, (connection) => insertAccount(connection, input, now), NAME_LOCK);
}

/** Column names come from the row types in new-account.ts, never from user input. */
async function insertRow(
	connection: Connection,
	table: string,
	row: Record<string, string | number>
): Promise<void> {
	const columns = Object.keys(row);
	await connection.execute(
		`INSERT INTO \`${table}\` (${columns.map((column) => `\`${column}\``).join(', ')})
		 VALUES (${columns.map((column) => `:${column}`).join(', ')})`,
		row
	);
}

export async function checkPassword(
	db: Queryable,
	userId: string,
	password: string
): Promise<boolean> {
	const [rows] = await db.execute<PasswordRow[]>(
		'SELECT passwordHash, passwordSalt FROM auth WHERE UUID = :userId',
		{ userId }
	);
	const stored = storedHash(rows[0]);
	const matches = verifyPassword(password, stored ?? DECOY_PASSWORD_HASH);
	return stored !== null && matches;
}

/** Whether OpenSim bars the account from logging in: a negative level, or no account at all. */
export async function isAccountDisabled(db: Queryable, userId: string): Promise<boolean> {
	const [rows] = await db.execute<(RowDataPacket & { UserLevel: number })[]>(
		'SELECT UserLevel FROM UserAccounts WHERE PrincipalID = :userId',
		{ userId }
	);
	return !rows[0] || rows[0].UserLevel < 0;
}

/** Sets a new password, as AuthenticationServiceBase.SetPassword does: new salt, new hash. */
export async function changePassword(
	db: Queryable,
	userId: string,
	password: string
): Promise<void> {
	const { hash, salt } = hashPassword(password);
	await db.execute(
		'UPDATE auth SET passwordHash = :hash, passwordSalt = :salt WHERE UUID = :userId',
		{ hash, salt, userId }
	);
}

export async function getAccountSummary(
	db: Queryable,
	userId: string
): Promise<AccountSummary | null> {
	const [rows] = await db.execute<SummaryRow[]>(
		`SELECT a.PrincipalID, a.FirstName, a.LastName, a.Created, g.Online, g.Login
		 FROM UserAccounts a
		 LEFT JOIN GridUser g ON g.UserID = a.PrincipalID
		 WHERE a.PrincipalID = :userId`,
		{ userId }
	);
	const row = rows[0];
	if (!row) return null;
	return {
		id: row.PrincipalID,
		firstName: row.FirstName,
		lastName: row.LastName,
		createdAt: fromUnixSeconds(row.Created),
		lastLoginAt: fromUnixSeconds(row.Login),
		// OpenSim writes "True" and "False".
		online: row.Online?.toLowerCase() === 'true'
	};
}

/** Why the account cannot be deleted from the portal, or null when it can. */
export async function getDeletionBlocker(
	db: Queryable,
	userId: string
): Promise<DeletionBlocker | null> {
	const [rows] = await db.execute<BlockerRow[]>(
		`SELECT a.UserLevel,
		        EXISTS (SELECT 1 FROM GridUser WHERE UserID = a.PrincipalID AND Online = 'true') AS online,
		        EXISTS (SELECT 1 FROM estate_settings WHERE EstateOwner = a.PrincipalID) AS estateOwner
		 FROM UserAccounts a
		 WHERE a.PrincipalID = :userId`,
		{ userId }
	);
	const row = rows[0];
	if (!row) return null;
	// The simulator keeps an online avatar's inventory in memory and would write it back.
	if (row.online) return 'account_online';
	// An estate without its owner cannot be managed from a viewer.
	if (row.estateOwner) return 'account_estate_owner';
	if (row.UserLevel > 0) return 'account_privileged';
	return null;
}

async function readNameChangeRow(
	db: Queryable,
	userId: string
): Promise<NameChangeRow | undefined> {
	// INTERVAL 1 MONTH keeps to the month's last day, as .NET's AddMonths does: Jan 31 gives Feb 28.
	const [rows] = await db.execute<NameChangeRow[]>(
		`SELECT a.FirstName, a.LastName,
		        EXISTS (SELECT 1 FROM GridUser WHERE UserID = a.PrincipalID AND Online = 'true') AS online,
		        EXISTS (SELECT 1 FROM estate_settings WHERE EstateOwner = a.PrincipalID) AS estateOwner,
		        (SELECT MAX(changed_at) FROM web_name_changes WHERE user_id = a.PrincipalID)
		          + INTERVAL 1 MONTH AS nextChangeAt
		 FROM UserAccounts a
		 WHERE a.PrincipalID = :userId`,
		{ userId }
	);
	return rows[0];
}

function nameChangeState(row: NameChangeRow | undefined, now: Date): NameChangeState {
	let blocker: NameChangeState['blocker'] = null;
	// A viewer logged in under the old name keeps it until it logs out.
	if (row?.online) blocker = 'account_online';
	// A new estate looks its owner up by the name in the simulator's settings, and creates
	// that account when no avatar has the name any more.
	else if (row?.estateOwner) blocker = 'name_change_estate_owner';

	const next = row?.nextChangeAt ?? null;
	return { blocker, nextChangeAt: next && next > now ? next : null };
}

/** Whether the account may change its name now, and if not, why or until when. */
export async function getNameChangeState(
	db: Queryable,
	userId: string,
	now = new Date()
): Promise<NameChangeState> {
	return nameChangeState(await readNameChangeRow(db, userId), now);
}

/**
 * Gives the account a new name, inside a transaction that holds NAME_LOCK, and returns the
 * name it had. Refused for an avatar in the grid or one that owns an estate. The simulator
 * reads UserAccounts at each login, so the old name stops working at once; everything else
 * follows the account's UUID. OpenSim itself has no name change: its viewer capability only
 * reads names.
 */
export async function renameAccount(
	connection: Connection,
	userId: string,
	name: { firstName: string; lastName: string },
	now = new Date()
): Promise<{ firstName: string; lastName: string }> {
	const row = await readNameChangeRow(connection, userId);
	if (!row) throw new Error(`No account ${userId}`);
	const { blocker } = nameChangeState(row, now);
	if (blocker) throw new NameChangeRefusedError(blocker);
	if (row.FirstName === name.firstName && row.LastName === name.lastName) {
		throw new NameChangeRefusedError('name_unchanged');
	}

	// The account itself matches when only the case changes.
	const [existing] = await connection.execute<RowDataPacket[]>(
		`SELECT 1 FROM UserAccounts
		 WHERE FirstName = :firstName AND LastName = :lastName AND PrincipalID <> :userId
		 LIMIT 1`,
		{ ...name, userId }
	);
	if (existing.length > 0) throw new NameTakenError();

	await connection.execute(
		'UPDATE UserAccounts SET FirstName = :firstName, LastName = :lastName WHERE PrincipalID = :userId',
		{ ...name, userId }
	);
	return { firstName: row.FirstName, lastName: row.LastName };
}

/** Gives the account a new name from the portal, at most once a month, and logs it. */
export async function changeName(
	db: Db,
	userId: string,
	name: { firstName: string; lastName: string },
	now = new Date()
): Promise<void> {
	await transaction(
		db,
		async (connection) => {
			const state = nameChangeState(await readNameChangeRow(connection, userId), now);
			if (state.blocker) throw new NameChangeRefusedError(state.blocker);
			if (state.nextChangeAt) throw new NameChangeRefusedError('name_change_too_soon');

			const old = await renameAccount(connection, userId, name, now);
			await connection.execute(
				`INSERT INTO web_name_changes
				   (user_id, old_first_name, old_last_name, new_first_name, new_last_name, changed_at)
				 VALUES (:userId, :oldFirstName, :oldLastName, :firstName, :lastName, :now)`,
				{ userId, oldFirstName: old.firstName, oldLastName: old.lastName, ...name, now }
			);
		},
		NAME_LOCK
	);
}

/**
 * Rows that belong to the account alone. What it built or left in the world stays: objects
 * and parcels belong to the regions, the simulator holds them in memory and would write
 * them back, and estate lists are cached the same way. Assets stay too, since objects and
 * other inventories may use them. Friends also matches Hypergrid entries, "<id>;<url>;...".
 */
const DELETE_STATEMENTS = [
	'DELETE FROM inventoryitems WHERE avatarID = :id',
	'DELETE FROM inventoryfolders WHERE agentID = :id',
	'DELETE FROM Avatars WHERE PrincipalID = :id',
	'DELETE FROM AgentPrefs WHERE PrincipalID = :id',
	"DELETE FROM Friends WHERE PrincipalID = :id OR Friend = :id OR Friend LIKE CONCAT(:id, ';%')",
	'DELETE FROM im_offline WHERE PrincipalID = :id',
	'DELETE FROM userprofile WHERE useruuid = :id',
	'DELETE FROM userdata WHERE UserId = :id',
	'DELETE FROM usernotes WHERE useruuid = :id OR targetuuid = :id',
	'DELETE FROM userpicks WHERE creatoruuid = :id',
	'DELETE FROM usersettings WHERE useruuid = :id',
	'DELETE FROM classifieds WHERE creatoruuid = :id',
	'DELETE FROM os_groups_membership WHERE PrincipalID = :id',
	'DELETE FROM os_groups_rolemembership WHERE PrincipalID = :id',
	'DELETE FROM os_groups_principals WHERE PrincipalID = :id',
	'DELETE FROM os_groups_invites WHERE PrincipalID = :id',
	'DELETE FROM GridUser WHERE UserID = :id',
	'DELETE FROM tokens WHERE UUID = :id',
	'DELETE FROM auth WHERE UUID = :id',
	'DELETE FROM web_sessions WHERE user_id = :id',
	'DELETE FROM web_customers WHERE user_id = :id',
	'DELETE FROM web_name_changes WHERE user_id = :id',
	'DELETE FROM UserAccounts WHERE PrincipalID = :id'
];

/** Deletes the account and everything that is its alone, inside a transaction. */
export async function deleteAccountRows(connection: Connection, userId: string): Promise<void> {
	const blocker = await getDeletionBlocker(connection, userId);
	if (blocker) throw new DeletionBlockedError(blocker);
	for (const sql of DELETE_STATEMENTS) await connection.execute(sql, { id: userId });
}

/** Deletes the account and everything that is its alone, in one transaction. */
export async function deleteAccount(db: Db, userId: string): Promise<void> {
	await transaction(db, (connection) => deleteAccountRows(connection, userId));
}
