import { error } from '@sveltejs/kit';
import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from 'shared/server/db';
import {
	fromUnixSeconds,
	getDeletionBlocker,
	type DeletionBlocker
} from 'shared/server/opensim/accounts';
import { SERVICES_ACCOUNT_ID } from './grid.js';

export const AVATARS_PER_PAGE = 50;

export interface AvatarListItem {
	id: string;
	firstName: string;
	lastName: string;
	level: number;
	createdAt: Date | null;
	lastLoginAt: Date | null;
	online: boolean;
	/** Null without the Money Server, or for an avatar it does not know yet. */
	balance: number | null;
}

interface ListRow extends RowDataPacket {
	PrincipalID: string;
	FirstName: string;
	LastName: string;
	UserLevel: number;
	Created: number | null;
	Online: string | null;
	Login: string | null;
	balance?: number | null;
}

interface TotalRow extends RowDataPacket {
	total: number;
}

/** UserAccounts holds names in Latin-1: a search with any other character finds nobody. */
const LATIN1 = /^[\x20-\x7E\xA0-\xFF]*$/;

const likePrefix = (value: string) => `${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

/**
 * The filter for a search: names that start with the words typed, "First Last" or either
 * part alone. Names compare without case, through the collation of UserAccounts.
 */
function searchFilter(query: string): { sql: string; params: Record<string, string> } {
	const words = query.split(/ +/).filter(Boolean);
	if (words.length === 0) return { sql: '', params: {} };
	if (words.length === 1) {
		return {
			sql: 'AND (a.FirstName LIKE :word OR a.LastName LIKE :word)',
			params: { word: likePrefix(words[0]) }
		};
	}
	return {
		sql: 'AND a.FirstName LIKE :first AND a.LastName LIKE :last',
		params: { first: likePrefix(words[0]), last: likePrefix(words.slice(1).join(' ')) }
	};
}

/**
 * One page of the avatars whose name starts with `query`, by name, and how many match.
 * `withBalance` reads the Money Server's balances, which a grid without it does not have.
 */
export async function searchAvatars(
	db: Queryable,
	query: string,
	page: number,
	withBalance: boolean
): Promise<{ avatars: AvatarListItem[]; total: number }> {
	if (!LATIN1.test(query)) return { avatars: [], total: 0 };
	const filter = searchFilter(query);
	const params = { services: SERVICES_ACCOUNT_ID, ...filter.params };

	const [totals] = await db.execute<TotalRow[]>(
		`SELECT COUNT(*) AS total FROM UserAccounts a WHERE a.PrincipalID <> :services ${filter.sql}`,
		params
	);
	const [rows] = await db.execute<ListRow[]>(
		`SELECT a.PrincipalID, a.FirstName, a.LastName, a.UserLevel, a.Created, g.Online, g.Login
		        ${withBalance ? ', b.balance' : ''}
		 FROM UserAccounts a
		 LEFT JOIN GridUser g ON g.UserID = a.PrincipalID
		 ${withBalance ? 'LEFT JOIN balances b ON b.user = a.PrincipalID' : ''}
		 WHERE a.PrincipalID <> :services ${filter.sql}
		 ORDER BY a.FirstName, a.LastName
		 LIMIT :limit OFFSET :offset`,
		{ ...params, limit: AVATARS_PER_PAGE, offset: (page - 1) * AVATARS_PER_PAGE }
	);
	return {
		total: Number(totals[0].total),
		avatars: rows.map((row) => ({
			id: row.PrincipalID,
			firstName: row.FirstName,
			lastName: row.LastName,
			level: row.UserLevel,
			createdAt: fromUnixSeconds(row.Created),
			lastLoginAt: fromUnixSeconds(row.Login),
			// OpenSim writes "True" and "False".
			online: row.Online?.toLowerCase() === 'true',
			balance: row.balance ?? null
		}))
	};
}

export interface AvatarDetails extends AvatarListItem {
	email: string;
	estateOwner: boolean;
	savedCard: boolean;
}

interface DetailsRow extends ListRow {
	Email: string | null;
	estateOwner: number;
	savedCard: number;
}

export async function getAvatar(db: Queryable, id: string): Promise<AvatarDetails | null> {
	const [rows] = await db.execute<DetailsRow[]>(
		`SELECT a.PrincipalID, a.FirstName, a.LastName, a.UserLevel, a.Created, a.Email, g.Online, g.Login,
		        EXISTS (SELECT 1 FROM estate_settings WHERE EstateOwner = a.PrincipalID) AS estateOwner,
		        EXISTS (SELECT 1 FROM web_customers
		                WHERE user_id = a.PrincipalID AND payment_method_id IS NOT NULL) AS savedCard
		 FROM UserAccounts a
		 LEFT JOIN GridUser g ON g.UserID = a.PrincipalID
		 WHERE a.PrincipalID = :id AND a.PrincipalID <> :services`,
		{ id, services: SERVICES_ACCOUNT_ID }
	);
	const row = rows[0];
	if (!row) return null;
	return {
		id: row.PrincipalID,
		firstName: row.FirstName,
		lastName: row.LastName,
		level: row.UserLevel,
		createdAt: fromUnixSeconds(row.Created),
		lastLoginAt: fromUnixSeconds(row.Login),
		online: row.Online?.toLowerCase() === 'true',
		balance: null,
		email: row.Email ?? '',
		estateOwner: row.estateOwner === 1,
		savedCard: row.savedCard === 1
	};
}

export type PurchaseStatus = 'pending' | 'crediting' | 'credited' | 'credit_failed' | 'failed';

export interface Purchase {
	id: string;
	amount: number;
	priceCents: number;
	status: PurchaseStatus;
	createdAt: Date;
}

interface PurchaseRow extends RowDataPacket {
	id: string;
	amount: number;
	price_cents: number;
	status: PurchaseStatus;
	created_at: Date;
}

/** The avatar's last 50 currency purchases on the portal, newest first. */
export async function getPurchases(db: Queryable, userId: string): Promise<Purchase[]> {
	const [rows] = await db.execute<PurchaseRow[]>(
		`SELECT id, amount, price_cents, status, created_at FROM web_purchases
		 WHERE user_id = :userId ORDER BY created_at DESC LIMIT 50`,
		{ userId }
	);
	return rows.map((row) => ({
		id: row.id,
		amount: row.amount,
		priceCents: row.price_cents,
		status: row.status,
		createdAt: row.created_at
	}));
}

export interface NameChange {
	id: number;
	oldName: string;
	newName: string;
	changedAt: Date;
}

interface NameChangeRow extends RowDataPacket {
	id: number;
	old_first_name: string;
	old_last_name: string;
	new_first_name: string;
	new_last_name: string;
	changed_at: Date;
}

/** The names the avatar left through the portal, newest first. */
export async function getNameChanges(db: Queryable, userId: string): Promise<NameChange[]> {
	const [rows] = await db.execute<NameChangeRow[]>(
		`SELECT id, old_first_name, old_last_name, new_first_name, new_last_name, changed_at
		 FROM web_name_changes WHERE user_id = :userId ORDER BY changed_at DESC, id DESC`,
		{ userId }
	);
	return rows.map((row) => ({
		id: row.id,
		oldName: `${row.old_first_name} ${row.old_last_name}`,
		newName: `${row.new_first_name} ${row.new_last_name}`,
		changedAt: row.changed_at
	}));
}

/** The avatar a change page is about, or a 404 for the page. */
export async function requireAvatar(db: Queryable, id: string): Promise<AvatarDetails> {
	const avatar = await getAvatar(db, id);
	if (!avatar) error(404, 'No such avatar');
	return avatar;
}

/** Logs the avatar out of the portal, everywhere. */
export async function endPortalSessions(db: Queryable, userId: string): Promise<void> {
	await db.execute('DELETE FROM web_sessions WHERE user_id = :userId', { userId });
}

/**
 * Why the admin cannot delete the avatar, or null when it can: the portal's reasons, the
 * admin's own account, a saved card whose Stripe customer would stay behind, and currency
 * left (`balance`, null without the Money Server), which an admin removes first.
 */
export type AdminDeletionBlocker =
	DeletionBlocker | 'own_account' | 'card_without_stripe' | 'currency_left';

export async function getAdminDeletionBlocker(
	db: Queryable,
	avatar: AvatarDetails,
	adminId: string,
	stripeConfigured: boolean,
	balance: number | null
): Promise<AdminDeletionBlocker | null> {
	if (avatar.id === adminId) return 'own_account';
	const blocker = await getDeletionBlocker(db, avatar.id);
	if (blocker) return blocker;
	if (avatar.savedCard && !stripeConfigured) return 'card_without_stripe';
	if (balance !== null && balance > 0) return 'currency_left';
	return null;
}
