import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { envChecks } from 'shared/env';

/** Checked when the server starts: a missing or invalid value stops it with the variable's name. */

const { required, port, optional, optionalHttpUrl, cookieDomain } = envChecks(building);

/** "9101-9108": the UDP ports the compose publishes and the firewall opens for new regions. */
function portRange(value: string | undefined): { from: number; to: number } | null {
	if (!value) return null;
	const match = /^(\d{1,5})-(\d{1,5})$/.exec(value.trim());
	const [from, to] = match ? [Number(match[1]), Number(match[2])] : [0, 0];
	if (!match || from < 1 || to > 65535 || from > to)
		throw new Error('Not a range such as 9101-9108');
	return { from, to };
}

export const variables = defineEnvVars({
	MYSQL_HOST: {
		schema: required,
		description: 'Host of the MariaDB server holding the OpenSim database'
	},
	MYSQL_PORT: { schema: port, description: 'Port of the MariaDB server, 3306 by default' },
	MYSQL_DATABASE: { schema: required, description: 'Name of the OpenSim database' },
	MYSQL_USER: {
		schema: required,
		description: "The admin's own MariaDB account, created by setup-db"
	},
	MYSQL_PASSWORD: { schema: required, description: "Password of the admin's MariaDB account" },
	OPENSIM_GRID_NAME: { schema: required, description: 'Grid name shown on every page' },
	MONEY_SERVER_URL: {
		schema: optionalHttpUrl,
		description:
			'The Money Server on the Docker network, e.g. http://money:8008/; blank hides the currency'
	},
	MONEY_SCRIPT_KEY: {
		schema: optional,
		description: 'MoneyScriptAccessKey of the Money Server, the same value as its MONEY_SCRIPT_KEY'
	},
	REMOTE_ADMIN_URL: {
		schema: optionalHttpUrl,
		description:
			"The simulator's RemoteAdmin on the Docker network, e.g. http://opensim:9500/; blank hides the regions"
	},
	REMOTE_ADMIN_PASSWORD: {
		schema: optional,
		description: "RemoteAdmin's password, the simulator's OPENSIM_REMOTE_ADMIN_PASSWORD"
	},
	REGIONS_DIR: {
		schema: optional,
		description: "The simulator's Regions folder, mounted writable, e.g. /regions"
	},
	REGION_PORTS: {
		schema: portRange,
		description:
			'UDP ports published and opened for new regions, e.g. 9101-9108; blank turns region creation off'
	},
	STRIPE_SECRET_KEY: {
		schema: optional,
		description:
			"The portal's Stripe secret key, to rename or delete an avatar's Stripe customer; blank leaves them"
	},
	THEME_COOKIE_DOMAIN: {
		schema: cookieDomain,
		description:
			'A domain above the sites, e.g. world.example.com, so they share the theme; blank keeps it per site'
	}
});
