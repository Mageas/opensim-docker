import { CELL } from 'shared/grid';

/** A region as the world map shows it. Positions and sizes are in map cells of 256 m. */
export interface MapRegion {
	name: string;
	x: number;
	y: number;
	width: number;
	height: number;
	avatars: number;
}

/** Map units are metres: a zoom-1 tile of the simulator covers one cell, 256 m in 256 pixels. */
export type PlacedRegion = MapRegion & { left: number; top: number };

export interface MapLayout {
	width: number;
	height: number;
	tiles: { key: string; href: string; left: number; top: number }[];
	regions: PlacedRegion[];
}

/** Places the regions north up, in map units, around the smallest box that holds them all. */
export function mapLayout(regions: MapRegion[]): MapLayout {
	const minX = Math.min(...regions.map((region) => region.x));
	const minY = Math.min(...regions.map((region) => region.y));
	const maxX = Math.max(...regions.map((region) => region.x + region.width - 1));
	const maxY = Math.max(...regions.map((region) => region.y + region.height - 1));
	const left = (x: number) => (x - minX) * CELL;
	const top = (y: number) => (maxY - y) * CELL;

	return {
		width: (maxX - minX + 1) * CELL,
		height: (maxY - minY + 1) * CELL,
		// A larger region has one tile per cell, as the simulator stores them.
		tiles: regions.flatMap((region) =>
			Array.from({ length: region.width * region.height }, (_, index) => {
				const x = region.x + (index % region.width);
				const y = region.y + Math.floor(index / region.width);
				return { key: `${x}-${y}`, href: `/api/tiles/${x}-${y}.jpg`, left: left(x), top: top(y) };
			})
		),
		regions: regions.map((region) => ({
			...region,
			left: left(region.x),
			top: top(region.y + region.height - 1)
		}))
	};
}

/** What the viewport shows: the map point at its centre, and screen pixels per map unit. */
export interface View {
	x: number;
	y: number;
	scale: number;
}

export interface Size {
	width: number;
	height: number;
}

export interface Point {
	x: number;
	y: number;
}

/** Room around the regions when the whole map is shown. */
const MARGIN = CELL / 2;
/** Zoomed out, a cell is at least this many pixels, unless the whole map needs less. */
const MIN_CELL_PIXELS = 6;
/** Zoomed in, past twice the tile's own resolution it only gets blurry. */
const MAX_CELL_PIXELS = 512;
/** The first view never draws a cell larger than this, so one region does not fill the screen. */
const START_CELL_PIXELS = 192;
/** Around a place, its region takes a third of the map, its neighbours the rest. */
const FOCUS_ROOM = 3;

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}

/** The whole map, centred. */
export function fitView(layout: MapLayout, size: Size): View {
	return {
		x: layout.width / 2,
		y: layout.height / 2,
		scale: Math.min(
			size.width / (layout.width + 2 * MARGIN),
			size.height / (layout.height + 2 * MARGIN),
			START_CELL_PIXELS / CELL
		)
	};
}

/** A point of a region in the middle, the region about a third of the map. */
export function focusView(region: PlacedRegion, size: Size, point = placePoint(region)): View {
	return {
		...point,
		scale: Math.min(
			size.width / (region.width * CELL * FOCUS_ROOM),
			size.height / (region.height * CELL * FOCUS_ROOM),
			MAX_CELL_PIXELS / CELL
		)
	};
}

/** Keeps the scale within its limits and the centre over the map, so it is never lost. */
export function clampView(layout: MapLayout, size: Size, view: View): View {
	const min = Math.min(MIN_CELL_PIXELS / CELL, fitView(layout, size).scale);
	return {
		x: clamp(view.x, 0, layout.width),
		y: clamp(view.y, 0, layout.height),
		scale: clamp(view.scale, min, MAX_CELL_PIXELS / CELL)
	};
}

/** Moves the map with the pointer: a drag of `dx` pixels to the right shows what lies west. */
export function panView(layout: MapLayout, size: Size, view: View, dx: number, dy: number): View {
	return clampView(layout, size, {
		...view,
		x: view.x - dx / view.scale,
		y: view.y - dy / view.scale
	});
}

/** The map point under a viewport point. */
function mapPoint(size: Size, view: View, point: Point): Point {
	return {
		x: view.x + (point.x - size.width / 2) / view.scale,
		y: view.y + (point.y - size.height / 2) / view.scale
	};
}

/** Zooms by `factor`, keeping the map point under `point` where it is. */
export function zoomView(
	layout: MapLayout,
	size: Size,
	view: View,
	factor: number,
	point: Point = { x: size.width / 2, y: size.height / 2 }
): View {
	const anchor = mapPoint(size, view, point);
	const scale = clampView(layout, size, { ...view, scale: view.scale * factor }).scale;
	return clampView(layout, size, {
		x: anchor.x - (point.x - size.width / 2) / scale,
		y: anchor.y - (point.y - size.height / 2) / scale,
		scale
	});
}

/** The part of the map that `view` shows in a viewport of `size`: left, top, width, height. */
export function viewRect(size: Size, view: View): [number, number, number, number] {
	const width = size.width / view.scale;
	const height = size.height / view.scale;
	return [view.x - width / 2, view.y - height / 2, width, height];
}

/**
 * A point in a region, as in a viewer: metres east and north of the region's south-west
 * corner, and a height. Map units are metres, north down.
 */
export interface Place {
	region: string;
	x: number;
	y: number;
	z: number;
}

/** Where a viewer lands when nothing else is said: the middle of the region, above the ground. */
export const DEFAULT_Z = 25;

/** The place under a map point, inside the region drawn there. */
export function placeAt(region: PlacedRegion, point: Point): Place {
	const width = region.width * CELL;
	const height = region.height * CELL;
	return {
		region: region.name,
		x: Math.round(clamp(point.x - region.left, 0, width - 1)),
		y: Math.round(clamp(region.top + height - point.y, 0, height - 1)),
		z: DEFAULT_Z
	};
}

/** The map point of a place, the middle of the region by default. */
export function placePoint(
	region: PlacedRegion,
	place: { x: number; y: number } = {
		x: (region.width * CELL) / 2,
		y: (region.height * CELL) / 2
	}
): Point {
	return { x: region.left + place.x, y: region.top + region.height * CELL - place.y };
}

/**
 * A hop:// link, which an OpenSim viewer opens at that place, on the grid of that login URI.
 * Viewers want the port even when it is the default one.
 */
export function viewerLink(loginUri: string, place: Place): string {
	const url = new URL(loginUri);
	const port = url.port || (url.protocol === 'https:' ? '443' : '80');
	return `hop://${url.hostname}:${port}/${encodeURIComponent(place.region)}/${place.x}/${place.y}/${place.z}`;
}

/** Lowercase, without accents or repeated spaces. */
function plainKey(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.replace(/\s+/g, ' ')
		.trim();
}

/** Numbers also without their leading zeros, so "test 98" finds "Test 098". */
function numberKey(text: string): string {
	return plainKey(text).replace(/\b0+(?=\d)/g, '');
}

const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** 0 when the name starts with the query, 1 when one of its words does, 2 when it holds it. */
function rank(name: string, query: string): number | null {
	const at = name.indexOf(query);
	if (at < 0) return null;
	if (at === 0) return 0;
	return name[at - 1] === ' ' ? 1 : 2;
}

/**
 * The name cut around the part the query matches, accents and case aside, to show that part
 * in bold. A match found only by leaving out leading zeros gets no bold.
 */
export function matchedPart(name: string, query: string): [string, string, string] {
	const wanted = plainKey(query);
	if (!wanted) return [name, '', ''];
	// Each character's plain form, and for each plain character the index it came from.
	let plain = '';
	const from: number[] = [];
	for (let index = 0; index < name.length; index++) {
		const key = name[index]
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '')
			.toLowerCase()
			.replace(/\s/g, ' ');
		plain += key;
		for (let k = 0; k < key.length; k++) from.push(index);
	}
	const at = plain.indexOf(wanted);
	if (at < 0) return [name, '', ''];
	const start = from[at];
	const end = from[at + wanted.length - 1] + 1;
	return [name.slice(0, start), name.slice(start, end), name.slice(end)];
}

/**
 * The regions whose name holds the query, best first: names that start with it, then names
 * with a word that does, then the rest, each group in name order.
 */
export function matchRegions<T extends { name: string }>(
	regions: T[],
	query: string,
	limit = 8
): T[] {
	const plain = plainKey(query);
	if (!plain) return [];
	const numbers = numberKey(query);
	return regions
		.map((region) => {
			const ranks = [
				rank(plainKey(region.name), plain),
				rank(numberKey(region.name), numbers)
			].filter((value) => value !== null);
			return { region, rank: ranks.length > 0 ? Math.min(...ranks) : null };
		})
		.filter((match): match is { region: T; rank: number } => match.rank !== null)
		.sort((a, b) => a.rank - b.rank || byName.compare(a.region.name, b.region.name))
		.slice(0, limit)
		.map(({ region }) => region);
}
