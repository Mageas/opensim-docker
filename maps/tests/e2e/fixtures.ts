/** The regions of the pretend simulator that tests/e2e/server.ts starts. */

export const SIMULATOR_PORT = 4188;

/** A pretend portal that hands out passes, for the maps on port 4186 (LOGIN_REQUIRED). */
export const PORTAL_PORT = 4187;
export const PASS_SECRET = 'e2e-pass-secret';

export const WORLD_REGIONS = [
	{
		id: '1eed0ed7-67ab-48b7-85f2-42b82b6d6ad7',
		name: 'Ma Region',
		x: 1000,
		y: 1000,
		avatars: 1,
		stats: {
			Dilatn: '0.98',
			SimFPS: '55',
			PhyFPS: '54.6',
			TotlFt: '18.18',
			Prims: '1203',
			AtvScr: '17',
			RegionName: 'Ma Region'
		}
	},
	{
		id: '4f1c2b9e-0d7a-4c3e-9b8f-1a2b3c4d5e6f',
		name: 'Test 001',
		x: 1002,
		y: 1000,
		avatars: 2,
		stats: {
			Dilatn: '1',
			SimFPS: '55',
			PhyFPS: '55',
			TotlFt: '17.5',
			Prims: '0',
			AtvScr: '0',
			RegionName: 'Test 001'
		}
	},
	// The simulator has no statistics for it.
	{
		id: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
		name: 'Quiet Cove',
		x: 1001,
		y: 1001,
		avatars: 0,
		stats: null
	},
	// A name to encode in every address, on 512 m: four cells.
	{
		id: '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f',
		name: 'Café/Bar 100%',
		x: 1004,
		y: 1002,
		size: 512,
		avatars: 0,
		stats: null
	}
];
