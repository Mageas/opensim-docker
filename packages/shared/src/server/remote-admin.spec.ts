import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
	broadcast,
	createRegion,
	deleteRegion,
	getAgents,
	queryRegion,
	RemoteAdminError,
	restartRegion,
	runCommand
} from './remote-admin.js';
import { methodResponse, parseMethodCall, type XmlRpcStruct } from './xmlrpc.js';

describe('RemoteAdmin client', () => {
	let server: Server | undefined;
	afterEach(
		() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
	);

	/** A RemoteAdmin that checks the password as the simulator does, then answers. */
	async function fakeRemoteAdmin(answer: (method: string, params: XmlRpcStruct) => XmlRpcStruct) {
		const calls: XmlRpcStruct[] = [];
		server = createServer((request, response) => {
			let body = '';
			request.on('data', (chunk: Buffer) => (body += chunk.toString()));
			request.on('end', () => {
				const call = parseMethodCall(body);
				calls.push({ method: call.method, ...call.params });
				const result =
					call.params.password === 'secret'
						? answer(call.method, call.params)
						: { success: false, error: 'wrong password' };
				response.setHeader('content-type', 'text/xml');
				response.end(methodResponse(result));
			});
		});
		await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
		const { port } = server.address() as AddressInfo;
		return { url: `http://127.0.0.1:${port}/`, calls };
	}

	it('sends the password with each call and reads the answer', async () => {
		const fake = await fakeRemoteAdmin(() => ({ success: true, health: 5, message: 'Running' }));
		const remote = { url: fake.url, password: 'secret' };
		expect(await queryRegion(remote, 'region-id')).toEqual({ health: 5, message: 'Running' });
		await restartRegion(remote, 'region-id', 60);
		await broadcast(remote, 'Back in five');
		await runCommand(remote, 'reset user cache');
		expect(fake.calls).toEqual([
			{ method: 'admin_region_query', password: 'secret', region_id: 'region-id' },
			{
				method: 'admin_restart',
				password: 'secret',
				region_id: 'region-id',
				milliseconds: 60000,
				noticetype: 'dialog'
			},
			{ method: 'admin_broadcast', password: 'secret', message: 'Back in five' },
			{ method: 'admin_console_command', password: 'secret', command: 'reset user cache' }
		]);
	});

	it('creates and deletes a region with the parameters RemoteAdmin checks', async () => {
		const fake = await fakeRemoteAdmin(() => ({ success: true }));
		const remote = { url: fake.url, password: 'secret' };
		await createRegion(remote, {
			name: 'New Land',
			x: 1003,
			y: 1000,
			port: 9104,
			host: 'grid.example.org',
			estate: 'My Estate'
		});
		await deleteRegion(remote, { id: 'region-id', name: 'New Land' });
		expect(fake.calls).toEqual([
			{
				method: 'admin_create_region',
				password: 'secret',
				region_name: 'New Land',
				region_x: 1003,
				region_y: 1000,
				listen_ip: '0.0.0.0',
				listen_port: 9104,
				external_address: 'grid.example.org',
				estate_name: 'My Estate',
				persist: 'true',
				public: 'true'
			},
			{
				method: 'admin_delete_region',
				password: 'secret',
				region_id: 'region-id',
				region_name: 'New Land'
			}
		]);
	});

	it("lists a region's avatars from the arrays RemoteAdmin answers", async () => {
		const fake = await fakeRemoteAdmin(() => ({
			success: true,
			regions: [
				{
					name: 'Ma Region',
					id: 'region-id',
					agents: [
						{
							name: 'Ada Lovelace',
							id: 'ada-id',
							type: 'User',
							pos_x: '128.5',
							pos_y: '64',
							pos_z: '22.25'
						}
					]
				}
			]
		}));
		expect(await getAgents({ url: fake.url, password: 'secret' }, 'region-id')).toEqual([
			{
				id: 'ada-id',
				name: 'Ada Lovelace',
				type: 'User',
				position: { x: 128.5, y: 64, z: 22.25 }
			}
		]);
	});

	it("throws with RemoteAdmin's reason", async () => {
		const fake = await fakeRemoteAdmin(() => ({ success: true }));
		const query = queryRegion({ url: fake.url, password: 'wrong' }, 'region-id');
		await expect(query).rejects.toThrow(RemoteAdminError);
		await expect(query).rejects.toThrow('wrong password');
	});
});
