import {
	LOGIN_REQUIRED,
	MAPS_PASS_SECRET,
	MYSQL_DATABASE,
	MYSQL_HOST,
	MYSQL_PASSWORD,
	MYSQL_PORT,
	MYSQL_USER,
	OPENSIM_GRID_NAME,
	OPENSIM_LOGIN_URI,
	PORTAL_URL,
	REGIONS_DIR,
	SIMULATOR_URL,
	THEME_COOKIE_DOMAIN
} from '$app/env/private';
import { createDb, type Db } from 'shared/server/db';

/** What the pages show about the grid. */
export interface Grid {
	name: string;
	/** For the hop:// links that open a place in the viewer. */
	loginUri: string;
	/** Where to create an avatar; blank when there is no portal to link to. */
	portalUrl: string;
}

export interface Runtime {
	db: Db;
	grid: Grid;
	/** Null when the map is public; the secret the portal signs its passes with otherwise. */
	passSecret: string | null;
	/** Blank keeps the theme cookie to this host. */
	themeCookieDomain: string;
	simulatorUrl: string;
	regionsDir: string;
}

let current: Runtime | undefined;

/** Opens the database pool, once, at server start (the `init` hook). */
export function configure(): void {
	if (LOGIN_REQUIRED && (!PORTAL_URL || !MAPS_PASS_SECRET)) {
		throw new Error(
			'LOGIN_REQUIRED is true, so the map also needs PORTAL_URL and MAPS_PASS_SECRET'
		);
	}
	current = {
		db: createDb({
			host: MYSQL_HOST,
			port: MYSQL_PORT,
			database: MYSQL_DATABASE,
			user: MYSQL_USER,
			password: MYSQL_PASSWORD
		}),
		grid: { name: OPENSIM_GRID_NAME, loginUri: OPENSIM_LOGIN_URI, portalUrl: PORTAL_URL },
		passSecret: LOGIN_REQUIRED ? MAPS_PASS_SECRET : null,
		themeCookieDomain: THEME_COOKIE_DOMAIN,
		simulatorUrl: SIMULATOR_URL,
		regionsDir: REGIONS_DIR
	};
}

export function runtime(): Runtime {
	if (!current) throw new Error('configure() has not run');
	return current;
}
