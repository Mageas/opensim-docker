import type { Region } from 'shared/server/regions';

/** Where a new region can go in the grid, from the regions of the Regions folder. */

/** The ports of `range` that no region of the Regions folder holds, stopped ones included. */
export function freePorts(regions: Region[], range: { from: number; to: number }): number[] {
	const taken = new Set(regions.map((region) => region.port));
	const free: number[] = [];
	for (let port = range.from; port <= range.to; port++) if (!taken.has(port)) free.push(port);
	return free;
}

/** Whether a one-cell region at `x`, `y` would sit on a region of the list. */
export function cellTaken(regions: Region[], x: number, y: number): boolean {
	return regions.some(
		(region) =>
			x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height
	);
}

/** A cell for a new region: east of the easternmost one, on the row of the first. */
export function nextCell(regions: Region[]): { x: number; y: number } {
	if (regions.length === 0) return { x: 1000, y: 1000 };
	const x = Math.max(...regions.map((region) => region.x + region.width));
	return { x, y: regions[0].y };
}
