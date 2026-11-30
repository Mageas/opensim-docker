import {
	MONEY_SCRIPT_KEY,
	MONEY_SERVER_URL,
	MYSQL_DATABASE,
	MYSQL_HOST,
	MYSQL_PASSWORD,
	MYSQL_PORT,
	MYSQL_USER,
	OPENSIM_GRID_NAME,
	REGION_PORTS,
	REGIONS_DIR,
	REMOTE_ADMIN_PASSWORD,
	REMOTE_ADMIN_URL,
	STRIPE_SECRET_KEY,
	THEME_COOKIE_DOMAIN
} from '$app/env/private';
import Stripe from 'stripe';
import { createDb, type Db } from 'shared/server/db';
import type { MoneyServer } from 'shared/server/money-server';
import type { RemoteAdmin } from 'shared/server/remote-admin';

export interface Runtime {
	db: Db;
	gridName: string;
	/** Null when MONEY_SERVER_URL is blank: the grid runs without currency. */
	moneyServer: MoneyServer | null;
	/** Null when REMOTE_ADMIN_URL is blank: the admin leaves the regions alone. */
	regions: {
		remoteAdmin: RemoteAdmin;
		dir: string;
		/** The UDP ports a new region may take, null when REGION_PORTS is blank. */
		ports: { from: number; to: number } | null;
	} | null;
	/** Null when STRIPE_SECRET_KEY is blank: avatars' Stripe customers stay as they are. */
	stripe: Stripe | null;
	/** Blank keeps the theme cookie to this host. */
	themeCookieDomain: string;
}

let current: Runtime | undefined;

function configureMoneyServer(): MoneyServer | null {
	if (!MONEY_SERVER_URL) return null;
	if (!MONEY_SCRIPT_KEY)
		throw new Error('MONEY_SERVER_URL is set, so MONEY_SCRIPT_KEY is needed too');
	return { url: MONEY_SERVER_URL, scriptKey: MONEY_SCRIPT_KEY };
}

function configureRegions(): Runtime['regions'] {
	if (!REMOTE_ADMIN_URL) return null;
	const missing = Object.entries({ REMOTE_ADMIN_PASSWORD, REGIONS_DIR })
		.filter(([, value]) => !value)
		.map(([name]) => name);
	if (missing.length > 0) {
		throw new Error(`REMOTE_ADMIN_URL is set, so the regions also need ${missing.join(', ')}`);
	}
	return {
		remoteAdmin: { url: REMOTE_ADMIN_URL, password: REMOTE_ADMIN_PASSWORD },
		dir: REGIONS_DIR,
		ports: REGION_PORTS
	};
}

/** Opens the database pool, once, at server start (the `init` hook). */
export function configure(): void {
	current = {
		db: createDb({
			host: MYSQL_HOST,
			port: MYSQL_PORT,
			database: MYSQL_DATABASE,
			user: MYSQL_USER,
			password: MYSQL_PASSWORD
		}),
		gridName: OPENSIM_GRID_NAME,
		moneyServer: configureMoneyServer(),
		regions: configureRegions(),
		stripe: STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY, { maxNetworkRetries: 2 }) : null,
		themeCookieDomain: THEME_COOKIE_DOMAIN
	};
}

export function runtime(): Runtime {
	if (!current) throw new Error('configure() has not run');
	return current;
}
