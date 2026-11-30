/**
 * Playwright's web server: a throwaway database, a pretend simulator and its Regions
 * folder, a pretend portal, then three builds of the maps: port 4185 with no region and no
 * portal to link to, port 4186 for avatars logged in to the portal only, then port 4184 as
 * deployed. Playwright waits for 4184, which starts last.
 *
 *   node tests/e2e/server.ts
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { connectAsRoot, startTestDatabase } from '../support/database.ts';
import { PASS_SECRET, PORTAL_PORT, SIMULATOR_PORT, WORLD_REGIONS } from './fixtures.ts';

const { container, config } = await startTestDatabase();

// The simulator's Regions folder, as the maps read it.
const regionsDir = await mkdtemp(path.join(tmpdir(), 'e2e-regions-'));
await writeFile(
	path.join(regionsDir, 'Regions.ini'),
	WORLD_REGIONS.map((region) => {
		const size = 'size' in region ? `SizeX = ${region.size}\nSizeY = ${region.size}\n` : '';
		return `[${region.name}]\nRegionUUID = ${region.id}\nLocation = ${region.x},${region.y}\n${size}`;
	}).join('\n')
);
// No region yet, for the maps on port 4185.
const emptyRegionsDir = await mkdtemp(path.join(tmpdir(), 'e2e-no-regions-'));

// Its avatars in the grid, as OpenSim leaves them in GridUser.
const root = await connectAsRoot(config);
for (const region of WORLD_REGIONS) {
	for (let avatar = 0; avatar < region.avatars; avatar++) {
		await root.query(
			"INSERT INTO GridUser (UserID, LastRegionID, Online) VALUES (UUID(), ?, 'True')",
			[region.id]
		);
	}
}

/**
 * Answers like the portal's /maps/pass for an avatar always logged in: each visit opens a
 * session, named in a cookie of its own, and /logout ends it.
 */
const portal = createServer((request, response) => {
	void (async () => {
		const url = new URL(request.url ?? '/', 'http://localhost');
		const sid = /fake-portal-sid=(\w+)/.exec(request.headers.cookie ?? '')?.[1];
		if (url.pathname === '/logout') {
			if (sid) await root.query('DELETE FROM web_sessions WHERE id = ?', [sid]);
			response.writeHead(200).end('logged out');
			return;
		}
		if (url.pathname !== '/maps/pass') {
			response.writeHead(404).end();
			return;
		}
		const id = randomBytes(32).toString('hex');
		await root.query(
			'INSERT INTO web_sessions (id, user_id, created_at, expires_at) VALUES (?, UUID(), UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL 30 DAY)',
			[id]
		);
		const exp = Math.floor(Date.now() / 1000) + 60;
		const data = Buffer.from(JSON.stringify({ kind: 'ticket', sid: id, exp })).toString(
			'base64url'
		);
		const ticket = `${data}.${createHmac('sha256', PASS_SECRET).update(data).digest('base64url')}`;
		const back = new URL('http://localhost:4186/api/pass');
		back.searchParams.set('ticket', ticket);
		back.searchParams.set('to', url.searchParams.get('to') ?? '/');
		response
			.writeHead(303, { Location: back.href, 'Set-Cookie': `fake-portal-sid=${id}; Path=/` })
			.end();
	})();
});
await new Promise<void>((resolve) => portal.listen(PORTAL_PORT, '127.0.0.1', resolve));

/** Answers like the simulator's HTTP port: map tiles, and statistics for regions that have them. */
const simulator = createServer((request, response) => {
	const url = new URL(request.url ?? '/', 'http://localhost');
	// Quiet Cove's tile stays busy, as when the simulator's tile lock times out.
	if (url.pathname === '/map-1-1001-1001-objects.jpg') {
		response.writeHead(503).end();
		return;
	}
	if (/^\/map-1-\d+-\d+-objects\.jpg$/.test(url.pathname)) {
		response
			.writeHead(200, { 'Content-Type': 'image/jpeg' })
			.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
		return;
	}
	if (url.pathname === '/jsonSimStats') {
		const region = WORLD_REGIONS.find(
			(candidate) => candidate.id === url.searchParams.get('region')
		);
		const body = region?.stats ?? { Error: 'No Region data' };
		response.writeHead(200, { 'Content-Type': 'text/html' }).end(JSON.stringify(body));
		return;
	}
	response.writeHead(404).end();
});
await new Promise<void>((resolve) => simulator.listen(SIMULATOR_PORT, '127.0.0.1', resolve));

function startMaps(port: number, env: Record<string, string>): ChildProcess {
	return spawn(process.execPath, ['build/index.js'], {
		stdio: 'inherit',
		env: {
			...process.env,
			PORT: String(port),
			ORIGIN: `http://localhost:${port}`,
			MYSQL_HOST: config.host,
			MYSQL_PORT: String(config.port),
			MYSQL_DATABASE: config.database,
			MYSQL_USER: config.user,
			MYSQL_PASSWORD: config.password,
			OPENSIM_GRID_NAME: 'Test Grid',
			OPENSIM_LOGIN_URI: 'http://grid.example.org:9000/',
			PORTAL_URL: 'https://account.example.org',
			SIMULATOR_URL: `http://127.0.0.1:${SIMULATOR_PORT}/`,
			REGIONS_DIR: regionsDir,
			...env
		}
	});
}

async function waitForHealth(port: number): Promise<void> {
	for (let attempt = 0; attempt < 100; attempt++) {
		const ready = await fetch(`http://localhost:${port}/api/health`).then(
			(response) => response.ok,
			() => false
		);
		if (ready) return;
		await sleep(100);
	}
	throw new Error(`The maps on port ${port} did not start`);
}

const servers: ChildProcess[] = [];
let stopping = false;

/** One way out, whether Playwright stops us or a server exits on its own. */
async function shutdown(code: number) {
	if (stopping) return;
	stopping = true;
	for (const server of servers) server.kill('SIGTERM');
	simulator.close();
	portal.close();
	await root.end();
	await rm(regionsDir, { recursive: true });
	await rm(emptyRegionsDir, { recursive: true });
	await container.stop();
	process.exit(code);
}

process.on('SIGTERM', () => void shutdown(0));
process.on('SIGINT', () => void shutdown(0));

for (const [port, env] of [
	[4185, { REGIONS_DIR: emptyRegionsDir, PORTAL_URL: '' }],
	[
		4186,
		{
			LOGIN_REQUIRED: 'true',
			MAPS_PASS_SECRET: PASS_SECRET,
			PORTAL_URL: `http://127.0.0.1:${PORTAL_PORT}`
		}
	],
	[4184, {}]
] as const) {
	const server = startMaps(port, env);
	server.on('exit', (code) => void shutdown(code ?? 1));
	servers.push(server);
	await waitForHealth(port);
}
