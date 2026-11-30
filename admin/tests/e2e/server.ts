/**
 * Playwright's web server: a throwaway database holding 60 admin actions dated 2099, so that
 * they stay first whatever the tests log, a pretend Money Server on port 4196, a pretend
 * RemoteAdmin on port 4197 with a Regions folder, then the admin on port 4195, behind a pretend proxy (X-Forwarded-For) so each test can come from its own
 * address. The tests read the database's address from DATABASE_FILE, to make their avatars.
 *
 *   node tests/e2e/server.ts
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import { DATABASE_FILE } from './database-file.ts';
import { startMoneyServer } from 'shared/testing/money-server';
import { REGIONS_INI, startRemoteAdmin } from './remote-admin.ts';
import { connectAsRoot, startTestDatabase } from '../support/database.ts';

const PORT = 4195;
const MONEY_PORT = 4196;
const MONEY_SCRIPT_KEY = 'e2e-money';
const REMOTE_ADMIN_PORT = 4197;
const REMOTE_ADMIN_PASSWORD = 'e2e-remote';

const { container, config } = await startTestDatabase();

const root = await connectAsRoot(config);
try {
	const start = Date.UTC(2099, 10, 1, 12, 0);
	for (let index = 1; index <= 60; index++) {
		const number = String(index).padStart(2, '0');
		await root.query(
			`INSERT INTO admin_actions
			   (admin_id, admin_name, action, target_id, target_name, details, created_at)
			 VALUES (UUID(), 'Seed Admin', 'avatar.rename', UUID(), ?, ?, ?)`,
			[
				`Avatar ${number}`,
				JSON.stringify({ from: `Avatar ${String(index - 1).padStart(2, '0')}` }),
				new Date(start + index * 60_000)
			]
		);
	}
	// The estate a new region joins, as the simulator's first start makes it.
	await root.query(
		`INSERT INTO estate_settings (EstateName, AbuseEmailToEstateOwner, DenyAnonymous,
		   ResetHomeOnTeleport, FixedSun, DenyTransacted, BlockDwell, DenyIdentified, AllowVoice,
		   UseGlobalTime, PricePerMeter, TaxFree, AllowDirectTeleport, RedirectGridX, RedirectGridY,
		   ParentEstateID, SunPosition, EstateSkipScripts, BillableFactor, PublicAccess, AbuseEmail,
		   EstateOwner, DenyMinors)
		 VALUES ('Test Estate', 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, '', UUID(), 0)`
	);
} finally {
	await root.end();
}
await writeFile(DATABASE_FILE, JSON.stringify(config));

const moneyDb = mysql.createPool({
	host: config.host,
	port: config.port,
	database: config.database,
	user: 'root',
	password: config.rootPassword
});
const moneyServer = await startMoneyServer(moneyDb, MONEY_PORT, MONEY_SCRIPT_KEY);
const regionsDir = await mkdtemp(path.join(tmpdir(), 'opensim-admin-regions-'));
await writeFile(path.join(regionsDir, 'Regions.ini'), REGIONS_INI);
const remoteAdmin = await startRemoteAdmin(REMOTE_ADMIN_PORT, REMOTE_ADMIN_PASSWORD, regionsDir);

const admin: ChildProcess = spawn(process.execPath, ['build/index.js'], {
	stdio: 'inherit',
	env: {
		...process.env,
		PORT: String(PORT),
		ORIGIN: `http://localhost:${PORT}`,
		ADDRESS_HEADER: 'X-Forwarded-For',
		XFF_DEPTH: '1',
		MYSQL_HOST: config.host,
		MYSQL_PORT: String(config.port),
		MYSQL_DATABASE: config.database,
		MYSQL_USER: config.user,
		MYSQL_PASSWORD: config.password,
		OPENSIM_GRID_NAME: 'Test Grid',
		MONEY_SERVER_URL: `http://127.0.0.1:${MONEY_PORT}/`,
		MONEY_SCRIPT_KEY,
		REMOTE_ADMIN_URL: `http://127.0.0.1:${REMOTE_ADMIN_PORT}/`,
		REMOTE_ADMIN_PASSWORD,
		REGIONS_DIR: regionsDir,
		REGION_PORTS: '9101-9199'
	}
});

let stopping = false;

/** One way out, whether Playwright stops us or the admin exits on its own. */
async function shutdown(code: number) {
	if (stopping) return;
	stopping = true;
	admin.kill('SIGTERM');
	moneyServer.close();
	remoteAdmin.close();
	await moneyDb.end();
	await rm(regionsDir, { recursive: true, force: true });
	await container.stop();
	process.exit(code);
}

process.on('SIGTERM', () => void shutdown(0));
process.on('SIGINT', () => void shutdown(0));
admin.on('exit', (code) => void shutdown(code ?? 1));

for (let attempt = 0; attempt < 100; attempt++) {
	const ready = await fetch(`http://localhost:${PORT}/health`).then(
		(response) => response.ok,
		() => false
	);
	if (ready) break;
	await sleep(100);
}
