import { describe, expect, it } from 'vitest';
import type { Region } from 'shared/server/regions';
import { cellTaken, freePorts, nextCell } from './cells.js';

const region = (x: number, y: number, port: number | null, width = 1): Region => ({
	id: `${x}-${y}`,
	name: `${x}-${y}`,
	x,
	y,
	width,
	height: width,
	port,
	host: 'grid.example.org'
});

describe('freePorts', () => {
	it("leaves out the ports regions hold, a stopped region's too", () => {
		const regions = [region(1000, 1000, 9100), region(1001, 1000, 9102)];
		expect(freePorts(regions, { from: 9101, to: 9104 })).toEqual([9101, 9103, 9104]);
	});
});

describe('cellTaken', () => {
	it('sees the cells a larger region covers', () => {
		const regions = [region(1000, 1000, 9100, 2)];
		expect(cellTaken(regions, 1001, 1001)).toBe(true);
		expect(cellTaken(regions, 1002, 1000)).toBe(false);
	});
});

describe('nextCell', () => {
	it('goes east of the easternmost region, on the row of the first', () => {
		expect(nextCell([region(1000, 1000, 9100), region(1004, 1003, 9101, 2)])).toEqual({
			x: 1006,
			y: 1000
		});
		expect(nextCell([])).toEqual({ x: 1000, y: 1000 });
	});
});
