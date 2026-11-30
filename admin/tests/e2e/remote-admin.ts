import { randomUUID } from 'node:crypto';
import { readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import path from 'node:path';
import {
	methodResponse,
	parseMethodCall,
	type XmlRpcStruct,
	type XmlRpcValue
} from 'shared/server/xmlrpc';

const text = (value: XmlRpcValue | undefined) =>
	typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/** The regions the pretend simulator runs; one in the Regions folder is left out, as stopped. */
export const RUNNING_REGIONS: Record<string, { name: string; agents: XmlRpcStruct[] }> = {
	'1b2c3d4e-0000-4000-8000-000000000001': {
		name: 'Test Island',
		agents: [
			{
				name: 'Ada Visitor',
				id: '1b2c3d4e-0000-4000-8000-0000000000aa',
				type: 'User',
				pos_x: '128.4',
				pos_y: '64.6',
				pos_z: '22'
			}
		]
	},
	'1b2c3d4e-0000-4000-8000-000000000002': { name: 'Quiet Bay', agents: [] }
};

/**
 * A RemoteAdmin that checks the password as the simulator does, knows the running regions,
 * creates and deletes them in the Regions folder as the simulator does, and keeps every call,
 * which the tests read at GET /calls.
 */
export function startRemoteAdmin(
	port: number,
	password: string,
	regionsDir: string
): Promise<Server> {
	const calls: XmlRpcStruct[] = [];
	/** The regions created while running, whose files OpenSim does not keep track of. */
	const createdHere = new Set<string>();

	async function create(params: XmlRpcStruct): Promise<XmlRpcStruct> {
		const id = randomUUID();
		const name = text(params.region_name);
		const [x, y] = [text(params.region_x), text(params.region_y)];
		await writeFile(
			path.join(regionsDir, `${x}x${y}-${id}.ini`),
			`[${name}]\nRegionUUID = ${id}\nLocation = ${x},${y}\nInternalPort = ${text(params.listen_port)}\nExternalHostName = ${text(params.external_address)}\n`
		);
		RUNNING_REGIONS[id] = { name, agents: [] };
		createdHere.add(id);
		return { success: true, region_id: id, region_name: name };
	}

	/**
	 * Stops the region and removes its section from its file, and the file once empty, as
	 * OpenSim does for a region it read at its start, but not for one it created running.
	 */
	async function remove(params: XmlRpcStruct): Promise<XmlRpcStruct> {
		const id = text(params.region_id);
		const name = RUNNING_REGIONS[id]?.name;
		if (!name) return { success: false, error: 'Region not found' };
		delete RUNNING_REGIONS[id];
		if (createdHere.has(id)) return { success: true, region_id: id, region_name: name };
		for (const file of await readdir(regionsDir)) {
			const full = path.join(regionsDir, file);
			const sections = (await readFile(full, 'utf8')).split(/^(?=\[)/m);
			const kept = sections.filter((section) => !section.startsWith(`[${name}]`));
			if (kept.length === sections.length) continue;
			if (kept.join('').trim()) await writeFile(full, kept.join(''));
			else await unlink(full);
		}
		return { success: true, region_id: id, region_name: name };
	}

	async function answer(method: string, params: XmlRpcStruct): Promise<XmlRpcStruct> {
		if (params.password !== password) return { success: false, error: 'wrong password' };
		const region =
			typeof params.region_id === 'string' ? RUNNING_REGIONS[params.region_id] : undefined;
		switch (method) {
			case 'admin_region_query':
				return region
					? { success: true, health: 4, flags: 7, message: '' }
					: { success: false, error: 'Region not found' };
			case 'admin_get_agents':
				return region
					? {
							success: true,
							regions: [{ name: region.name, id: params.region_id ?? '', agents: region.agents }]
						}
					: { success: false, error: 'Region not found' };
			case 'admin_restart':
			case 'admin_save_oar':
				return region ? { success: true } : { success: false, error: 'Region not found' };
			case 'admin_broadcast':
			case 'admin_console_command':
				return { success: true };
			case 'admin_create_region':
				return create(params);
			case 'admin_delete_region':
				return remove(params);
			default:
				return { success: false, error: `No method ${method}` };
		}
	}

	const server = createServer((request, response) => {
		if (request.method === 'GET' && request.url === '/calls') {
			response.setHeader('content-type', 'application/json');
			response.end(JSON.stringify(calls));
			return;
		}
		let body = '';
		request.on('data', (chunk: Buffer) => (body += chunk.toString()));
		request.on('end', () => {
			const call = parseMethodCall(body);
			calls.push({ method: call.method, ...call.params });
			void answer(call.method, call.params).then((result) => {
				response.setHeader('content-type', 'text/xml');
				response.end(methodResponse(result));
			});
		});
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

/** The Regions folder the admin reads: the two running regions and a stopped one. */
export const REGIONS_INI = `[Test Island]
RegionUUID = 1b2c3d4e-0000-4000-8000-000000000001
Location = 1000,1000
InternalPort = 9001
ExternalHostName = grid.example.org

[Quiet Bay]
RegionUUID = 1b2c3d4e-0000-4000-8000-000000000002
Location = 1001,1000
InternalPort = 9002

[Stopped Spot]
RegionUUID = 1b2c3d4e-0000-4000-8000-000000000003
Location = 1002,1000
InternalPort = 9003
`;
