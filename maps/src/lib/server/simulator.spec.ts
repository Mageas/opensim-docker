import { describe, expect, it } from 'vitest';
import { parseSimStats } from './simulator.js';

/** Part of a /jsonSimStats answer from OpenSim 0.9.3.0. */
const ANSWER = {
	Dilatn: '0.98',
	SimFPS: '55',
	PhyFPS: '54.6',
	RootAg: '1',
	Prims: '1203',
	AtvScr: '17',
	TotlFt: '18.18',
	RegionName: 'Ma Region',
	ProcMem: '1404928',
	Version: 'OpenSim 0.9.3.0'
};

describe('parseSimStats', () => {
	it('turns the string values into numbers', () => {
		expect(parseSimStats(ANSWER)).toEqual({
			timeDilation: 0.98,
			simFps: 55,
			objects: 1203
		});
	});

	it('needs only the figures the region page shows', () => {
		const shown = { Dilatn: ANSWER.Dilatn, SimFPS: ANSWER.SimFPS, Prims: ANSWER.Prims };

		expect(parseSimStats(shown)).toEqual({ timeDilation: 0.98, simFps: 55, objects: 1203 });
	});

	it('gives nothing for a region without statistics', () => {
		expect(parseSimStats({ Error: 'No Region data', ProcMem: '1404928' })).toBeNull();
	});

	it('gives nothing for a missing or unreadable value', () => {
		expect(parseSimStats({ ...ANSWER, SimFPS: '' })).toBeNull();
		expect(parseSimStats({ ...ANSWER, Prims: 'many' })).toBeNull();
		expect(parseSimStats({ ...ANSWER, Dilatn: undefined })).toBeNull();
		expect(parseSimStats(null)).toBeNull();
		expect(parseSimStats('ok')).toBeNull();
	});
});
