import { MariaDbContainer, type StartedMariaDbContainer } from '@testcontainers/mariadb';
import mysql from 'mysql2/promise';
import { useCurrentDockerContext } from 'shared/testcontainers';
import { readMoneySchema, readOpenSimSchema } from 'shared/testing/opensim-schema';
import { setupDatabase } from 'shared/server/setup-db';

/**
 * A throwaway MariaDB, as the compose files run it, holding OpenSim 0.9.3.0's schema
 * (shared/testing/fixtures/opensim-schema.sql, dumped from a simulator's first start), the
 * Money Server's tables, and prepared by the shared setup-db, so tests use the portal's own restricted account.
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
		user: 'opensim_web',
		password: 'test-web',
		rootPassword: ROOT_PASSWORD
	};

	const root = await connectAsRoot(config, { multipleStatements: true });
	try {
		await root.query(await readOpenSimSchema());
		// As where the money service runs: its tables exist before web-setup grants them.
		await root.query(await readMoneySchema());
		await setupDatabase(root, config);
	} finally {
		await root.end();
	}
	return { container, config };
}

export function connectAsRoot(config: TestDatabase, options: mysql.ConnectionOptions = {}) {
	return mysql.createConnection({
		host: config.host,
		port: config.port,
		database: config.database,
		user: 'root',
		password: config.rootPassword,
		timezone: 'Z',
		...options
	});
}
