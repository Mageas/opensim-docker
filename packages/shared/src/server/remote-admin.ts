import { methodCall, parseMethodResponse, type XmlRpcStruct, type XmlRpcValue } from './xmlrpc.js';

/**
 * The simulator's RemoteAdmin, on the Docker network (port 9500, set up by
 * opensim/docker-entrypoint.sh). Every call carries the password; a failure comes back as
 * `success = false` with the reason in `error`.
 */
export interface RemoteAdmin {
	url: string;
	password: string;
}

export class RemoteAdminError extends Error {}

const TIMEOUT_MS = 15_000;

async function call(
	server: RemoteAdmin,
	method: string,
	params: XmlRpcStruct = {}
): Promise<XmlRpcStruct> {
	const response = await fetch(server.url, {
		method: 'POST',
		headers: { 'content-type': 'text/xml' },
		body: methodCall(method, { password: server.password, ...params }),
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!response.ok) throw new RemoteAdminError(`RemoteAdmin answered ${response.status}`);
	const result = parseMethodResponse(await response.text());
	if (result.success === false) {
		const reason = typeof result.error === 'string' ? result.error : 'no reason given';
		throw new RemoteAdminError(`RemoteAdmin refused ${method}: ${reason}`);
	}
	return result;
}

const text = (value: XmlRpcValue | undefined) => (typeof value === 'string' ? value : '');

/** What the simulator says of a region: OpenSim's health code (0 down, 5 running) and text. */
export async function queryRegion(
	server: RemoteAdmin,
	regionId: string
): Promise<{ health: number; message: string }> {
	const result = await call(server, 'admin_region_query', { region_id: regionId });
	return {
		health: typeof result.health === 'number' ? result.health : Number(text(result.health)),
		message: text(result.message)
	};
}

export interface RegionAgent {
	id: string;
	name: string;
	/** "User" for a viewer, "Npc" for a scripted one. */
	type: string;
	position: { x: number; y: number; z: number };
}

/** The avatars in a region now, children of neighbouring regions left out. */
export async function getAgents(server: RemoteAdmin, regionId: string): Promise<RegionAgent[]> {
	const result = await call(server, 'admin_get_agents', { region_id: regionId });
	const regions = Array.isArray(result.regions) ? result.regions : [];
	return regions.flatMap((region) => {
		if (typeof region !== 'object' || Array.isArray(region)) return [];
		const agents = Array.isArray(region.agents) ? region.agents : [];
		return agents.flatMap((agent): RegionAgent[] => {
			if (typeof agent !== 'object' || Array.isArray(agent)) return [];
			return [
				{
					id: text(agent.id),
					name: text(agent.name),
					type: text(agent.type),
					position: {
						x: Number(text(agent.pos_x)),
						y: Number(text(agent.pos_y)),
						z: Number(text(agent.pos_z))
					}
				}
			];
		});
	});
}

/** Restarts a region after `delaySeconds`, with notices to the avatars in it on the way. */
export async function restartRegion(
	server: RemoteAdmin,
	regionId: string,
	delaySeconds: number
): Promise<void> {
	await call(server, 'admin_restart', {
		region_id: regionId,
		milliseconds: delaySeconds * 1000,
		noticetype: 'dialog'
	});
}

/** Shows a message to every avatar in the grid. */
export async function broadcast(server: RemoteAdmin, message: string): Promise<void> {
	await call(server, 'admin_broadcast', { message });
}

/** Saves a region as an OAR file, a path on the simulator such as backups/name.oar. */
export async function saveOar(
	server: RemoteAdmin,
	regionId: string,
	filename: string
): Promise<void> {
	await call(server, 'admin_save_oar', { region_id: regionId, filename });
}

/**
 * Runs a console command. RemoteAdmin gives back nothing of what the console prints, so the
 * caller only knows the command was sent.
 */
export async function runCommand(server: RemoteAdmin, command: string): Promise<void> {
	await call(server, 'admin_console_command', { command });
}

export interface NewRegion {
	name: string;
	/** Location in map cells of 256 m, as in the Location of a Regions file. */
	x: number;
	y: number;
	/** The UDP port, which the compose must publish and the firewall let through. */
	port: number;
	/** The address viewers reach the region at, the simulator's OPENSIM_PUBLIC_HOST. */
	host: string;
	/** An estate that exists: RemoteAdmin needs an owner to make a new one. */
	estate: string;
}

/**
 * Starts a new region at once and writes its file into the Regions folder (the template
 * gives "<x>x<y>-<uuid>.ini"), so it comes back at each start.
 */
export async function createRegion(server: RemoteAdmin, region: NewRegion): Promise<void> {
	await call(server, 'admin_create_region', {
		region_name: region.name,
		region_x: region.x,
		region_y: region.y,
		listen_ip: '0.0.0.0',
		listen_port: region.port,
		external_address: region.host,
		estate_name: region.estate,
		persist: 'true',
		public: 'true'
	});
}

/**
 * Stops a region for good: OpenSim erases every object in it and removes its section from
 * its Regions file (the file itself when it was the last).
 */
export async function deleteRegion(
	server: RemoteAdmin,
	region: { id: string; name: string }
): Promise<void> {
	await call(server, 'admin_delete_region', { region_id: region.id, region_name: region.name });
}
