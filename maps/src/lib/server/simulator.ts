/**
 * The simulator's own HTTP port, reached over the Docker network: it serves the map tiles
 * it draws at startup and the statistics of each region.
 */

const TIMEOUT_MS = 3000;
/** Longer than the simulator's own 5 s wait for the lock it holds while drawing a tile. */
const TILE_TIMEOUT_MS = 8000;

export interface RegionStats {
	timeDilation: number;
	simFps: number;
	objects: number;
}

function toNumber(value: unknown): number | null {
	if (typeof value !== 'string' && typeof value !== 'number') return null;
	const number = Number(value);
	return value !== '' && Number.isFinite(number) ? number : null;
}

/**
 * Reads a /jsonSimStats answer, whose values are all strings. A region the simulator does
 * not run, or has no statistics for yet, comes back with an "Error" key instead.
 */
export function parseSimStats(body: unknown): RegionStats | null {
	if (typeof body !== 'object' || body === null || 'Error' in body) return null;
	const stats = body as Record<string, unknown>;
	const values = {
		timeDilation: toNumber(stats.Dilatn),
		simFps: toNumber(stats.SimFPS),
		objects: toNumber(stats.Prims)
	};
	if (Object.values(values).some((value) => value === null)) return null;
	return values as RegionStats;
}

/** Null when the simulator does not answer in time or has no statistics for the region. */
export async function fetchRegionStats(
	simulatorUrl: string,
	regionId: string
): Promise<RegionStats | null> {
	const url = new URL('jsonSimStats', simulatorUrl);
	url.searchParams.set('region', regionId);
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
		if (!response.ok) return null;
		// Served as text/html, though the body is JSON.
		return parseSimStats(JSON.parse(await response.text()));
	} catch (error) {
		console.warn(`[maps] no statistics for region ${regionId}:`, error);
		return null;
	}
}

const STATS_TTL_MS = 5000;
const statsCache = new Map<string, { at: number; stats: Promise<RegionStats | null> }>();

/**
 * The statistics of a region, asked of the simulator at most every 5 s whatever the number
 * of open pages: each /jsonSimStats call walks every thread of the simulator.
 */
export function cachedRegionStats(
	simulatorUrl: string,
	regionId: string
): Promise<RegionStats | null> {
	const now = Date.now();
	const entry = statsCache.get(regionId);
	if (entry && now - entry.at < STATS_TTL_MS) return entry.stats;
	const stats = fetchRegionStats(simulatorUrl, regionId);
	statsCache.set(regionId, { at: now, stats });
	return stats;
}

/**
 * A zoom-1 map tile: one 256 m cell. The simulator answers with a water tile where no
 * region drew one.
 */
export function fetchTile(simulatorUrl: string, x: number, y: number): Promise<Response> {
	return fetch(new URL(`map-1-${x}-${y}-objects.jpg`, simulatorUrl), {
		signal: AbortSignal.timeout(TILE_TIMEOUT_MS)
	});
}
