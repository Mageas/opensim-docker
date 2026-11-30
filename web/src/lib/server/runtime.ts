import Stripe from 'stripe';
import {
	CURRENCY_PER_EURO,
	MAPS_PASS_SECRET,
	MAPS_URL,
	MONEY_SCRIPT_KEY,
	MONEY_SERVER_URL,
	MYSQL_DATABASE,
	MYSQL_HOST,
	MYSQL_PASSWORD,
	MYSQL_PORT,
	MYSQL_USER,
	OPENSIM_GRID_NAME,
	OPENSIM_LOGIN_URI,
	PURCHASE_MAX_EUROS,
	SIGNUP_ENABLED,
	STRIPE_SECRET_KEY,
	STRIPE_WEBHOOK_SECRET,
	THEME_COOKIE_DOMAIN
} from '$app/env/private';
import { createDb, type Db } from 'shared/server/db';
import type { MoneyServer } from 'shared/server/money-server';
import type { Payments } from './money/purchases.js';

/** What the portal shows about the grid, for connecting a viewer. */
export interface Grid {
	name: string;
	loginUri: string;
}

export interface Runtime {
	db: Db;
	grid: Grid;
	/** False when the grid's administrator closed account creation. */
	signupEnabled: boolean;
	/** The map of the regions, a site of its own; blank when the grid runs none. */
	mapsUrl: string;
	/** Signs the pass to a map that needs a login; blank when the map is public. */
	mapsPassSecret: string;
	/** Blank keeps the theme cookie to this host. */
	themeCookieDomain: string;
	/** Null when MONEY_SERVER_URL is blank: the grid runs without currency. */
	moneyServer: MoneyServer | null;
	/** Null when STRIPE_SECRET_KEY is blank: viewers cannot buy currency. */
	payments: Payments | null;
}

function configureMoneyServer(): MoneyServer | null {
	if (!MONEY_SERVER_URL) return null;
	if (!MONEY_SCRIPT_KEY)
		throw new Error('MONEY_SERVER_URL is set, so MONEY_SCRIPT_KEY is needed too');
	return { url: MONEY_SERVER_URL, scriptKey: MONEY_SCRIPT_KEY };
}

function configurePayments(moneyServer: MoneyServer | null): Payments | null {
	if (!STRIPE_SECRET_KEY) return null;
	const missing = Object.entries({
		STRIPE_WEBHOOK_SECRET,
		CURRENCY_PER_EURO,
		PURCHASE_MAX_EUROS,
		MONEY_SERVER_URL
	})
		.filter(([, value]) => !value)
		.map(([name]) => name);
	if (missing.length > 0 || !moneyServer) {
		throw new Error(`STRIPE_SECRET_KEY is set, so payments also need ${missing.join(', ')}`);
	}
	return {
		stripe: new Stripe(STRIPE_SECRET_KEY, { maxNetworkRetries: 2 }),
		webhookSecret: STRIPE_WEBHOOK_SECRET,
		pricing: { perEuro: CURRENCY_PER_EURO!, maxCents: PURCHASE_MAX_EUROS! * 100 },
		moneyServer
	};
}

let current: Runtime | undefined;

/** Opens the database pool, once, at server start (the `init` hook). */
export function configure(): void {
	const moneyServer = configureMoneyServer();
	current = {
		db: createDb({
			host: MYSQL_HOST,
			port: MYSQL_PORT,
			database: MYSQL_DATABASE,
			user: MYSQL_USER,
			password: MYSQL_PASSWORD
		}),
		grid: { name: OPENSIM_GRID_NAME, loginUri: OPENSIM_LOGIN_URI },
		signupEnabled: SIGNUP_ENABLED,
		mapsUrl: MAPS_URL,
		mapsPassSecret: MAPS_PASS_SECRET,
		themeCookieDomain: THEME_COOKIE_DOMAIN,
		moneyServer,
		payments: configurePayments(moneyServer)
	};
}

export function runtime(): Runtime {
	if (!current) throw new Error('configure() has not run');
	return current;
}
