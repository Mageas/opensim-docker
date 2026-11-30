import { afterAll, inject } from 'vitest';
import { createDb, type Db } from 'shared/server/db';
import { connectAsRoot } from '../support/database.ts';

/**
 * The maps' pool (restricted account) and a root connection for writing the rows OpenSim
 * would. Both close after the file's tests.
 */
export function useDatabase() {
	const config = inject('database');
	const db: Db = createDb(config);
	const root = connectAsRoot(config);
	afterAll(async () => {
		await db.end();
		await (await root).end();
	});
	return { db, root: () => root, config };
}
