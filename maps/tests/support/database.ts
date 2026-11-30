import { MariaDbContainer, type StartedMariaDbContainer } from '@testcontainers/mariadb';
import mysql from 'mysql2/promise';
import { useCurrentDockerContext } from 'shared/testcontainers';

/**
 * A throwaway MariaDB, as the compose files run it, with the tables the maps read (GridUser,
 * as OpenSim 0.9.3.0 creates it, and the portal's web_sessions) and the maps' own account,
 * with the grants setup-db gives it.
 */

export interface TestDatabase {
	host: string;
	port: number;
	database: string;
	user: string;
	password: string;
	rootPassword: string;
}

const ROOT_PASSWORD = 'test-root';

const GRID_USER_TABLE = `
	CREATE TABLE GridUser (
		UserID varchar(255) NOT NULL,
		HomeRegionID char(36) NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
		HomePosition char(64) NOT NULL DEFAULT '<0,0,0>',
		HomeLookAt char(64) NOT NULL DEFAULT '<0,0,0>',
		LastRegionID char(36) NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
		LastPosition char(64) NOT NULL DEFAULT '<0,0,0>',
		LastLookAt char(64) NOT NULL DEFAULT '<0,0,0>',
		Online char(5) NOT NULL DEFAULT 'false',
		Login char(16) NOT NULL DEFAULT '0',
		Logout char(16) NOT NULL DEFAULT '0',
		PRIMARY KEY (UserID)
	) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_swedish_ci`;

const WEB_SESSIONS_TABLE = `
	CREATE TABLE web_sessions (
		id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
		user_id CHAR(36) CHARACTER SET latin1 COLLATE latin1_swedish_ci NOT NULL,
		created_at DATETIME NOT NULL,
		expires_at DATETIME NOT NULL,
		PRIMARY KEY (id)
	) ENGINE=InnoDB`;

export async function startTestDatabase(): Promise<{
	container: StartedMariaDbContainer;
	config: TestDatabase;
}> {
	useCurrentDockerContext();
	const container = await new MariaDbContainer('mariadb:11.4')
		.withDatabase('opensim')
		.withRootPassword(ROOT_PASSWORD)
		.withCommand(['--character-set-server=utf8mb4', '--collation-server=utf8mb4_unicode_ci'])
		.start();

	const config: TestDatabase = {
		host: container.getHost(),
		port: container.getPort(),
		database: 'opensim',
		user: 'opensim_maps',
		password: 'test-maps',
		rootPassword: ROOT_PASSWORD
	};

	const root = await connectAsRoot(config);
	try {
		await root.query(GRID_USER_TABLE);
		await root.query(WEB_SESSIONS_TABLE);
		await root.query("CREATE USER ?@'%' IDENTIFIED BY ?", [config.user, config.password]);
		await root.query("GRANT SELECT (Online, LastRegionID) ON opensim.GridUser TO ?@'%'", [
			config.user
		]);
		await root.query("GRANT SELECT (id, expires_at) ON opensim.web_sessions TO ?@'%'", [
			config.user
		]);
	} finally {
		await root.end();
	}
	return { container, config };
}

export function connectAsRoot(config: TestDatabase) {
	return mysql.createConnection({
		host: config.host,
		port: config.port,
		database: config.database,
		user: 'root',
		password: config.rootPassword,
		timezone: 'Z'
	});
}
