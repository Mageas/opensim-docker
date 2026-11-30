import { describe, expect, it } from 'vitest';
import { CELL } from 'shared/grid';
import {
	clampView,
	fitView,
	focusView,
	mapLayout,
	matchedPart,
	matchRegions,
	panView,
	placeAt,
	placePoint,
	viewRect,
	viewerLink,
	zoomView,
	type MapRegion
} from './world.js';

const region = (name: string, x: number, y: number, size = 1): MapRegion => ({
	name,
	x,
	y,
	width: size,
	height: size,
	avatars: 0
});

describe('mapLayout', () => {
	it('fits the box around the regions, north up', () => {
		const layout = mapLayout([region('Home', 1000, 1000), region('North east', 1002, 1001)]);

		expect(layout).toMatchObject({ width: 3 * CELL, height: 2 * CELL });
		expect(layout.regions.map(({ name, left, top }) => ({ name, left, top }))).toEqual([
			{ name: 'Home', left: 0, top: CELL },
			{ name: 'North east', left: 2 * CELL, top: 0 }
		]);
	});

	it('gives a larger region one tile per cell, at the top left of its area', () => {
		const layout = mapLayout([region('Large', 1000, 1000, 2)]);

		expect(layout.regions[0]).toMatchObject({ left: 0, top: 0, width: 2, height: 2 });
		expect(layout.tiles).toEqual([
			{ key: '1000-1000', href: '/api/tiles/1000-1000.jpg', left: 0, top: CELL },
			{ key: '1001-1000', href: '/api/tiles/1001-1000.jpg', left: CELL, top: CELL },
			{ key: '1000-1001', href: '/api/tiles/1000-1001.jpg', left: 0, top: 0 },
			{ key: '1001-1001', href: '/api/tiles/1001-1001.jpg', left: CELL, top: 0 }
		]);
	});
});

/** The RC's layout: a home region, then a 15 by 10 block of test regions to its east. */
const rc = mapLayout([
	region('Ma Region', 1000, 1000),
	...Array.from({ length: 150 }, (_, index) =>
		region(`Test ${index + 1}`, 1002 + (index % 15), 1000 + Math.floor(index / 15))
	)
]);
const desktop = { width: 1000, height: 600 };
const wide = { width: 1400, height: 900 };

describe('views', () => {
	it('shows the whole map with a margin', () => {
		const view = fitView(rc, wide);

		expect(view).toMatchObject({ x: rc.width / 2, y: rc.height / 2 });
		expect(view.scale * (rc.width + CELL)).toBeCloseTo(wide.width);
	});

	it('never draws one region larger than 192 pixels at first', () => {
		const one = mapLayout([region('Alone', 1000, 1000)]);

		expect(fitView(one, desktop).scale * CELL).toBe(192);
	});

	it('centres a region on a third of the map, its neighbours around it', () => {
		const home = rc.regions[0];

		expect(focusView(home, desktop)).toEqual({
			x: CELL / 2,
			y: rc.height - CELL / 2,
			scale: desktop.height / (3 * CELL)
		});
		expect(focusView(home, desktop, { x: 10, y: rc.height - 20 })).toMatchObject({
			x: 10,
			y: rc.height - 20
		});
	});

	it('keeps the centre over the map and the zoom within its limits', () => {
		const view = clampView(rc, desktop, { x: -5000, y: 99999, scale: 100 });

		expect(view).toEqual({ x: 0, y: rc.height, scale: 2 });
	});

	it('moves the map with a drag', () => {
		const view = { x: 1000, y: 1000, scale: 0.5 };

		expect(panView(rc, desktop, view, 100, -50)).toEqual({ x: 800, y: 1100, scale: 0.5 });
	});

	it('zooms around the pointer, keeping the point under it in place', () => {
		const view = { x: 1000, y: 1000, scale: 0.25 };
		const pointer = { x: 800, y: 150 };

		const zoomed = zoomView(rc, desktop, view, 2, pointer);

		expect(zoomed.scale).toBe(0.5);
		// The map point under the pointer, before and after.
		const under = ({ x, y, scale }: { x: number; y: number; scale: number }) => ({
			x: x + (pointer.x - desktop.width / 2) / scale,
			y: y + (pointer.y - desktop.height / 2) / scale
		});
		expect(under(zoomed)).toEqual(under(view));
	});

	it('gives the part of the map a view shows', () => {
		expect(viewRect(desktop, { x: 1000, y: 500, scale: 0.5 })).toEqual([0, -100, 2000, 1200]);
	});
});

describe('matchRegions', () => {
	const names = (query: string, limit?: number) =>
		matchRegions(
			[
				'Test 001',
				'Test 010',
				'Test 098',
				'Test 100',
				'Ma Region',
				'Harbour West',
				'Westgate',
				'Île Verte'
			].map((name) => ({ name })),
			query,
			limit
		).map((region) => region.name);

	it('puts names that start with the query first, then words, then the rest', () => {
		expect(names('west')).toEqual(['Westgate', 'Harbour West']);
		expect(names('te')).toEqual([
			'Test 001',
			'Test 010',
			'Test 098',
			'Test 100',
			'Île Verte',
			'Westgate'
		]);
		expect(names('gion')).toEqual(['Ma Region']);
	});

	it('ignores case, accents and leading zeros', () => {
		expect(names('ILE')).toEqual(['Île Verte']);
		expect(names('test 98')).toEqual(['Test 098']);
		expect(names('test 0')).toEqual(['Test 001', 'Test 010', 'Test 098']);
		expect(names('test 1')).toEqual(['Test 001', 'Test 010', 'Test 100']);
	});

	it('gives nothing for a blank query, and at most the limit', () => {
		expect(names('  ')).toEqual([]);
		expect(names('test', 2)).toEqual(['Test 001', 'Test 010']);
	});
});

describe('matchedPart', () => {
	it('cuts the name around the match, case and accents aside', () => {
		expect(matchedPart('Test 001', 'test')).toEqual(['', 'Test', ' 001']);
		expect(matchedPart('Grand Marché', 'marche')).toEqual(['Grand ', 'Marché', '']);
		expect(matchedPart('Île Verte', 'ile v')).toEqual(['', 'Île V', 'erte']);
	});

	it('gives no bold for a blank query or a match found without leading zeros', () => {
		expect(matchedPart('Test 001', '  ')).toEqual(['Test 001', '', '']);
		expect(matchedPart('Test 001', 'test 1')).toEqual(['Test 001', '', '']);
	});
});

describe('places', () => {
	const layout = mapLayout([region('Home', 1000, 1000), region('Large', 1001, 1000, 2)]);
	const [home, large] = layout.regions;

	it('reads metres east and north of the south-west corner under a map point', () => {
		expect(placeAt(home, { x: 10, y: 2 * CELL - 20 })).toEqual({
			region: 'Home',
			x: 10,
			y: 20,
			z: 25
		});
		expect(placeAt(large, { x: CELL + 300.4, y: 0 })).toMatchObject({ x: 300, y: 511 });
	});

	it('keeps a point on the edge inside the region', () => {
		expect(placeAt(home, { x: -3, y: 9999 })).toMatchObject({ x: 0, y: 0 });
	});

	it('finds the map point of a place, the middle by default', () => {
		expect(placePoint(home, { x: 10, y: 20 })).toEqual({ x: 10, y: 2 * CELL - 20 });
		expect(placePoint(large)).toEqual({ x: 2 * CELL, y: CELL });
	});
});

describe('viewerLink', () => {
	it('points at the place on the grid of the login URI', () => {
		expect(
			viewerLink('http://rc.opensim.dokserv.fr:9100/', {
				region: 'Ma Region',
				x: 128,
				y: 128,
				z: 25
			})
		).toBe('hop://rc.opensim.dokserv.fr:9100/Ma%20Region/128/128/25');
		expect(viewerLink('http://grid.example.org/', { region: 'Café/Bar', x: 3, y: 4, z: 90 })).toBe(
			'hop://grid.example.org:80/Caf%C3%A9%2FBar/3/4/90'
		);
	});
});
