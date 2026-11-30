import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { envChecks } from 'shared/env';

/** Checked when the server starts: a missing or invalid value stops it with the variable's name. */

const { required, port, httpUrl, optional, optionalHttpUrl, flag, cookieDomain } =
	envChecks(building);

function positiveInteger(value: string | undefined): number | null {
	if (!value) return null;
	const number = Number(value);
	if (!Number.isSafeInteger(number) || number < 1) throw new Error('Not a whole number above 0');
	return number;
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
		description: "The portal's own MariaDB account, created by setup-db"
	},
	MYSQL_PASSWORD: { schema: required, description: "Password of the portal's MariaDB account" },
	OPENSIM_GRID_NAME: { schema: required, description: 'Grid name shown on every page' },
	OPENSIM_LOGIN_URI: {
		schema: httpUrl,
		description: 'Login URI that viewers add, e.g. http://grid.example.org:9000/'
	},
	SIGNUP_ENABLED: {
		schema: flag(true),
		description: 'false closes account creation; true by default'
	},
	THEME_COOKIE_DOMAIN: {
		schema: cookieDomain,
		description:
			'A domain above the sites, e.g. world.example.com, so they share the theme; blank keeps it per site'
	},
	MAPS_PASS_SECRET: {
		schema: optional,
		description:
			"Signs the pass that lets portal users into a map run with LOGIN_REQUIRED, the map's MAPS_PASS_SECRET"
	},
	MAPS_URL: {
		schema: optionalHttpUrl,
		description: 'The map of the regions, e.g. https://maps.world.example.com; blank hides the link'
	},
	STRIPE_SECRET_KEY: {
		schema: optional,
		description:
			'Stripe secret key, sk_test_ in a sandbox. Blank turns payments off; set, it needs every variable below'
	},
	STRIPE_WEBHOOK_SECRET: {
		schema: optional,
		description: 'Signing secret (whsec_) of the Stripe webhook endpoint <portal>/stripe/webhook'
	},
	CURRENCY_PER_EURO: {
		schema: positiveInteger,
		description: 'Currency units that one euro buys'
	},
	PURCHASE_MAX_EUROS: {
		schema: positiveInteger,
		description: 'The most that one purchase may charge, in euros'
	},
	MONEY_SERVER_URL: {
		schema: optionalHttpUrl,
		description:
			'The Money Server on the Docker network, e.g. http://money:8008/: purchases are credited there, and an account that is deleted gives its currency back there; blank for a grid without currency'
	},
	MONEY_SCRIPT_KEY: {
		schema: optional,
		description: 'MoneyScriptAccessKey of the Money Server, the same value as its MONEY_SCRIPT_KEY'
	}
});
