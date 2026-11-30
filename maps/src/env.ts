import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { envChecks } from 'shared/env';

/** Checked when the server starts: a missing or invalid value stops it with the variable's name. */

const { required, port, httpUrl, optional, optionalHttpUrl, flag, cookieDomain } =
	envChecks(building);

export const variables = defineEnvVars({
	MYSQL_HOST: {
		schema: required,
		description: 'Host of the MariaDB server holding the OpenSim database'
	},
	MYSQL_PORT: { schema: port, description: 'Port of the MariaDB server, 3306 by default' },
	MYSQL_DATABASE: { schema: required, description: 'Name of the OpenSim database' },
	MYSQL_USER: {
		schema: required,
		description: "The maps' own MariaDB account, created by setup-db"
	},
	MYSQL_PASSWORD: { schema: required, description: "Password of the maps' MariaDB account" },
	OPENSIM_GRID_NAME: { schema: required, description: 'Grid name shown on every page' },
	OPENSIM_LOGIN_URI: {
		schema: httpUrl,
		description: 'Login URI of the grid, for the hop:// links, e.g. http://grid.example.org:9000/'
	},
	PORTAL_URL: {
		schema: optionalHttpUrl,
		description: 'The account portal, linked from the header and the bubble; blank hides the links'
	},
	LOGIN_REQUIRED: {
		schema: flag(false),
		description:
			'true shows the map to avatars logged in to the portal only; needs PORTAL_URL and MAPS_PASS_SECRET'
	},
	MAPS_PASS_SECRET: {
		schema: optional,
		description: "Checks the portal's pass, the portal's MAPS_PASS_SECRET"
	},
	THEME_COOKIE_DOMAIN: {
		schema: cookieDomain,
		description:
			'A domain above the sites, e.g. world.example.com, so they share the theme; blank keeps it per site'
	},
	SIMULATOR_URL: {
		schema: httpUrl,
		description: 'The simulator on the Docker network, e.g. http://opensim:9000/'
	},
	REGIONS_DIR: {
		schema: required,
		description: "The simulator's Regions folder, mounted read-only, e.g. /regions"
	}
});
