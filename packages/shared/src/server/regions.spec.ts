import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	findRegion,
	parseRegionsIni,
	readRegions,
	removeRegionSection,
	type Region
} from './regions.js';

/** As docker-entrypoint.sh writes it on the first start. */
const ENTRYPOINT_INI = `; One section per region. Each region needs its own InternalPort (UDP).

[Ma Region]
RegionUUID = 1EED0ED7-67AB-48B7-85F2-42B82B6D6AD7
Location = 1000,1000
InternalAddress = 0.0.0.0
InternalPort = 9100
AllowAlternatePorts = False
ExternalHostName = rc.opensim.dokserv.fr
SizeX = 256
SizeY = 256
SizeZ = 4096
`;

describe('parseRegionsIni', () => {
	it('reads the file the entrypoint writes', () => {
		expect(parseRegionsIni(ENTRYPOINT_INI)).toEqual([
			{
				id: '1eed0ed7-67ab-48b7-85f2-42b82b6d6ad7',
				name: 'Ma Region',
				x: 1000,
				y: 1000,
				width: 1,
				height: 1,
				port: 9100,
				host: 'rc.opensim.dokserv.fr'
			}
		]);
	});

	it('reads several sections, quoted values, comments and a larger region', () => {
		const text = [
			'[Test 001]',
			'RegionUUID = "4f1c2b9e-0d7a-4c3e-9b8f-1a2b3c4d5e6f"',
			'Location = 1002, 1000',
			'InternalPort = 9101',
			'# SizeX is left out: 256 by default',
			'',
			'[Large]',
			'regionuuid = 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d ; set by hand',
			'location = 1010,1010',
			'SizeX = 512',
			'SizeY = 768'
		].join('\r\n');

		expect(parseRegionsIni(text)).toEqual([
			{
				id: '4f1c2b9e-0d7a-4c3e-9b8f-1a2b3c4d5e6f',
				name: 'Test 001',
				x: 1002,
				y: 1000,
				width: 1,
				height: 1,
				port: 9101,
				host: null
			},
			{
				id: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
				name: 'Large',
				x: 1010,
				y: 1010,
				width: 2,
				height: 3,
				port: null,
				host: null
			}
		]);
	});

	it('keeps a quoted value followed by a comment', () => {
		const [region] = parseRegionsIni(
			'[Quoted]\nRegionUUID = "1eed0ed7-67ab-48b7-85f2-42b82b6d6ad7" ; the home region\nLocation = "1000,1000" # middle\n'
		);

		expect(region).toMatchObject({ id: home.id, x: 1000, y: 1000 });
	});

	it('leaves out a section the simulator could not start', () => {
		const text = [
			'[No location]',
			'RegionUUID = 4f1c2b9e-0d7a-4c3e-9b8f-1a2b3c4d5e6f',
			'[No id]',
			'Location = 1000,1000',
			'[Bad id]',
			'RegionUUID = not-a-uuid',
			'Location = 1000,1000'
		].join('\n');

		expect(parseRegionsIni(text)).toEqual([]);
	});
});

describe('readRegions', () => {
	it('reads every .ini file of the folder, sorted by name with numbers in order', async () => {
		const dir = await mkdtemp(path.join(tmpdir(), 'regions-'));
		const section = (name: string, id: string, x: number) =>
			`[${name}]\nRegionUUID = ${id}\nLocation = ${x},1000\n`;
		try {
			await writeFile(path.join(dir, 'Regions.ini'), ENTRYPOINT_INI);
			await writeFile(
				path.join(dir, 'Tests.ini'),
				section('Test 010', '00000000-0000-4000-8000-000000000010', 1011) +
					section('Test 002', '00000000-0000-4000-8000-000000000002', 1003)
			);
			// The simulator skips these too.
			await writeFile(path.join(dir, 'Old.ini.bak'), section('Old', home.id, 1));
			await writeFile(path.join(dir, 'Upper.INI'), section('Upper', home.id, 2));

			const regions = await readRegions(dir);

			expect(regions.map((region) => region.name)).toEqual(['Ma Region', 'Test 002', 'Test 010']);
		} finally {
			await rm(dir, { recursive: true });
		}
	});

	it('keeps the first of two regions with one name or on the same cells', async () => {
		const dir = await mkdtemp(path.join(tmpdir(), 'regions-'));
		const section = (name: string, id: string, x: number, size = 256) =>
			`[${name}]\nRegionUUID = ${id}\nLocation = ${x},1000\nSizeX = ${size}\nSizeY = ${size}\n`;
		try {
			await writeFile(
				path.join(dir, 'A.ini'),
				section('Plaza', '00000000-0000-4000-8000-000000000001', 1000) +
					section('Large', '00000000-0000-4000-8000-000000000002', 1002, 512)
			);
			await writeFile(
				path.join(dir, 'B.ini'),
				section('plaza', '00000000-0000-4000-8000-000000000003', 1010) +
					section('Inside', '00000000-0000-4000-8000-000000000004', 1003) +
					section('Beside', '00000000-0000-4000-8000-000000000005', 1004)
			);

			const regions = await readRegions(dir);

			expect(regions.map((region) => region.name)).toEqual(['Beside', 'Large', 'Plaza']);
		} finally {
			await rm(dir, { recursive: true });
		}
	});
});

const home: Region = {
	id: '1eed0ed7-67ab-48b7-85f2-42b82b6d6ad7',
	name: 'Ma Region',
	x: 1000,
	y: 1000,
	width: 1,
	height: 1,
	port: 9100,
	host: '127.0.0.1'
};

describe('findRegion', () => {
	it('matches the name without case', () => {
		expect(findRegion([home], 'ma region')).toBe(home);
		expect(findRegion([home], 'Ma Region 2')).toBeUndefined();
	});
});

describe('removeRegionSection', () => {
	it('takes the section out of its file, and the file once empty', async () => {
		const dir = await mkdtemp(path.join(tmpdir(), 'regions-'));
		try {
			await writeFile(
				path.join(dir, 'Regions.ini'),
				'; Comment\n[Ma Region]\nLocation = 1000,1000\n\n[Beside]\nLocation = 1001,1000\n'
			);
			await writeFile(path.join(dir, '1003x1000-id.ini'), '[Alone]\nLocation = 1003,1000\n');

			expect(await removeRegionSection(dir, 'Ma Region')).toBe(true);
			expect(await readFile(path.join(dir, 'Regions.ini'), 'utf8')).toBe(
				'; Comment\n[Beside]\nLocation = 1001,1000\n'
			);
			expect(await removeRegionSection(dir, 'Alone')).toBe(true);
			expect(await readdir(dir)).toEqual(['Regions.ini']);
			expect(await removeRegionSection(dir, 'Nowhere')).toBe(false);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
