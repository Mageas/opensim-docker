import { tmpdir } from 'node:os';
import path from 'node:path';

/** Where the e2e server leaves the test database's address for the tests. */
export const DATABASE_FILE = path.join(tmpdir(), 'opensim-admin-e2e-database.json');
