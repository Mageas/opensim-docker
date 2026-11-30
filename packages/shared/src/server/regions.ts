import { readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RowDataPacket } from 'mysql2/promise';
import { CELL } from '../grid.js';
import type { Queryable } from './db.js';

/**
 * Standalone keeps the region list in memory, with no table to read it from: the sites
 * read the simulator's own Regions/*.ini files instead, one section per region.
 */

export interface Region {
	/** Lowercase, as OpenSim writes region ids into GridUser. */
	id: string;
	name: string;
	/** Location and size in map cells of 256 m. */
	x: number;
	y: number;
	width: number;
	height: number;
	/** The UDP port viewers reach it on (InternalPort), null when the file gives none. */
	port: number | null;
	/** The address viewers reach it at (ExternalHostName), which the entrypoint writes. */
	host: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const LOCATION = /^(\d+)\s*,\s*(\d+)/;

function cells(meters: string | undefined): number {
	const value = Number(/^\d+/.exec(meters ?? '')?.[0] ?? CELL);
	return Math.max(1, Math.floor(value / CELL));
}

/** Null for a section the simulator could not start: no RegionUUID or no Location. */
function toRegion(name: string, keys: Map<string, string>): Region | null {
	const id = UUID.exec(keys.get('regionuuid') ?? '')?.[0];
	const location = LOCATION.exec(keys.get('location') ?? '');
	if (!id || !location) return null;
	return {
		id: id.toLowerCase(),
		name,
		x: Number(location[1]),
		y: Number(location[2]),
		width: cells(keys.get('sizex')),
		height: cells(keys.get('sizey')),
		port: /^\d+$/.test(keys.get('internalport') ?? '') ? Number(keys.get('internalport')) : null,
		host: keys.get('externalhostname') || null
	};
}

/** The regions of one .ini file, read the way Nini reads it: `;` and `#` start comments. */
export function parseRegionsIni(text: string): Region[] {
	const regions: Region[] = [];
	let name: string | null = null;
	let keys = new Map<string, string>();
	const close = () => {
		const region = name === null ? null : toRegion(name, keys);
		if (region) regions.push(region);
	};

	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith(';') || line.startsWith('#')) continue;
		const section = /^\[(.+)\]$/.exec(line);
		if (section) {
			close();
			name = section[1].trim();
			keys = new Map();
			continue;
		}
		const equals = line.indexOf('=');
		if (equals > 0) {
			const value = line.slice(equals + 1).trim();
			// A quoted value may be followed by a comment, which stays outside the quotes.
			const quoted = /^"([^"]*)"/.exec(value);
			keys.set(line.slice(0, equals).trim().toLowerCase(), quoted ? quoted[1] : value);
		}
	}
	close();
	return regions;
}

const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function overlaps(a: Region, b: Region): boolean {
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * The simulator refuses a region whose name or cells another one already holds, but its
 * section stays in the file: keep the first, as the simulator does.
 */
function withoutClashes(regions: Region[]): Region[] {
	const kept: Region[] = [];
	for (const region of regions) {
		const name = region.name.toLowerCase();
		const clash = kept.some(
			(other) => other.name.toLowerCase() === name || overlaps(other, region)
		);
		if (!clash) kept.push(region);
	}
	return kept;
}

/** Every region of the folder, sorted by name. The simulator loads `*.ini`, case included. */
export async function readRegions(dir: string): Promise<Region[]> {
	const files = (await readdir(dir)).filter((file) => file.endsWith('.ini')).sort();
	const texts = await Promise.all(files.map((file) => readFile(path.join(dir, file), 'utf8')));
	return withoutClashes(texts.flatMap(parseRegionsIni)).sort((a, b) =>
		byName.compare(a.name, b.name)
	);
}

const REGIONS_TTL_MS = 10_000;
let cached: { dir: string; at: number; regions: Promise<Region[]> } | null = null;

/**
 * Removes a region's section from the file of the folder that holds it, and the file once
 * no section is left, as OpenSim does when it deletes a region it read at its start. It
 * leaves the file of a region it created while running, which it does not keep track of.
 * Returns whether a section went.
 */
export async function removeRegionSection(dir: string, name: string): Promise<boolean> {
	const header = `[${name}]`;
	for (const file of (await readdir(dir)).filter((entry) => entry.endsWith('.ini'))) {
		const full = path.join(dir, file);
		const lines = (await readFile(full, 'utf8')).split(/\r?\n/);
		const start = lines.findIndex((line) => line.trim() === header);
		if (start === -1) continue;
		const next = lines.findIndex((line, index) => index > start && /^\s*\[.+\]\s*$/.test(line));
		const kept = [...lines.slice(0, start), ...(next === -1 ? [] : lines.slice(next))];
		if (kept.some((line) => /^\s*\[.+\]\s*$/.test(line))) await writeFile(full, kept.join('\n'));
		else await unlink(full);
		return true;
	}
	return false;
}

/** Reads the files again at the next call, after a region was added or removed. */
export function forgetCurrentRegions(): void {
	cached = null;
}

/** The region list, read from the files at most every 10 s: tiles and statistics ask often. */
export function currentRegions(dir: string): Promise<Region[]> {
	const now = Date.now();
	if (!cached || cached.dir !== dir || now - cached.at > REGIONS_TTL_MS) {
		const entry = { dir, at: now, regions: readRegions(dir) };
		cached = entry;
		entry.regions.catch(() => {
			if (cached === entry) cached = null;
		});
	}
	return cached.regions;
}

/** The region that covers a map cell, if any. */
export function regionAt(regions: Region[], x: number, y: number): Region | undefined {
	return regions.find(
		(region) =>
			x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height
	);
}

/** OpenSim compares region names without case. */
export function findRegion(regions: Region[], name: string): Region | undefined {
	const wanted = name.toLowerCase();
	return regions.find((region) => region.name.toLowerCase() === wanted);
}

interface CountRow extends RowDataPacket {
	regionId: string;
	avatars: number;
}

/**
 * Avatars in the grid by region id. The simulator sets LastRegionID each time an avatar
 * arrives in a region, and leaves Online at true after a login that never reached one.
 */
export async function countAvatarsByRegion(db: Queryable): Promise<Map<string, number>> {
	const [rows] = await db.query<CountRow[]>(
		`SELECT LOWER(LastRegionID) AS regionId, COUNT(*) AS avatars
		 FROM GridUser
		 WHERE Online = 'true'
		 GROUP BY LOWER(LastRegionID)`
	);
	return new Map(rows.map((row) => [row.regionId, Number(row.avatars)]));
}
