/**
 * Playwright's web server: a throwaway database, then three builds of the portal on it,
 * behind a pretend proxy (X-Forwarded-For) so each test can come from its own address: port
 * 4175 with account creation closed and no map, port 4176 with payments on (its Stripe key
 * reaches no Stripe, so tests stay on the pages that need none) and a pretend Money Server
 * on port 4177, then port 4174 as deployed by default. Playwright waits for 4174, which
 * starts last. The tests read the database's address from DATABASE_FILE, to give an avatar
 * currency.
 *
 *   node tests/e2e/server.ts
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import mysql from 'mysql2/promise';
import { startMoneyServer } from 'shared/testing/money-server';
import { startTestDatabase } from '../support/database.ts';
import { DATABASE_FILE } from './database-file.ts';

const MONEY_PORT = 4177;
const MONEY_SCRIPT_KEY = 'e2e-money';

const { container, config } = await startTestDatabase();
await writeFile(DATABASE_FILE, JSON.stringify(config));

const moneyDb = mysql.createPool({
	host: config.host,
	port: config.port,
	database: config.database,
	user: 'root',
	password: config.rootPassword
});
const moneyServer = await startMoneyServer(moneyDb, MONEY_PORT, MONEY_SCRIPT_KEY);

function startPortal(port: number, env: Record<string, string>): ChildProcess {
	return spawn(process.execPath, ['build/index.js'], {
		stdio: 'inherit',
		env: {
			...process.env,
			PORT: String(port),
			ORIGIN: `http://localhost:${port}`,
			ADDRESS_HEADER: 'X-Forwarded-For',
			XFF_DEPTH: '1',
			MYSQL_HOST: config.host,
			MYSQL_PORT: String(config.port),
			MYSQL_DATABASE: config.database,
			MYSQL_USER: config.user,
			MYSQL_PASSWORD: config.password,
			OPENSIM_GRID_NAME: 'Test Grid',
			OPENSIM_LOGIN_URI: 'http://grid.example.org:9000/',
			MAPS_URL: 'https://maps.example.org',
			MAPS_PASS_SECRET: 'e2e-pass-secret',
			...env
		}
	});
}

async function waitForHealth(port: number): Promise<void> {
	for (let attempt = 0; attempt < 100; attempt++) {
		const ready = await fetch(`http://localhost:${port}/health`).then(
			(response) => response.ok,
			() => false
		);
		if (ready) return;
		await sleep(100);
	}
	throw new Error(`The portal on port ${port} did not start`);
}

const portals: ChildProcess[] = [];
let stopping = false;

/** One way out, whether Playwright stops us or a portal exits on its own. */
async function shutdown(code: number) {
	if (stopping) return;
	stopping = true;
	for (const portal of portals) portal.kill('SIGTERM');
	moneyServer.close();
	await moneyDb.end();
	await container.stop();
	process.exit(code);
}

process.on('SIGTERM', () => void shutdown(0));
process.on('SIGINT', () => void shutdown(0));

for (const [port, env] of [
	[4175, { SIGNUP_ENABLED: 'false', MAPS_URL: '' }],
	[
		4176,
		{
			STRIPE_SECRET_KEY: 'sk_test_e2e',
			STRIPE_WEBHOOK_SECRET: 'whsec_e2e',
			CURRENCY_PER_EURO: '250',
			PURCHASE_MAX_EUROS: '50',
			MONEY_SERVER_URL: `http://127.0.0.1:${MONEY_PORT}/`,
			MONEY_SCRIPT_KEY
		}
	],
	[4174, {}]
] as const) {
	const portal = startPortal(port, env);
	portal.on('exit', (code) => void shutdown(code ?? 1));
	portals.push(portal);
	await waitForHealth(port);
}
