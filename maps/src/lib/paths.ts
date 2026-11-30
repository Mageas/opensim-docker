import { resolve } from '$app/paths';
import type { Place } from './world.js';

/** A region's address, as in Second Life's maps: its name, then a place in it if any. */
export function regionPath(name: string): string {
	return resolve('/[region]/[[x=coord]]/[[y=coord]]/[[z=coord]]', {
		region: encodeURIComponent(name)
	});
}

export function placePath(place: Place): string {
	return resolve('/[region]/[[x=coord]]/[[y=coord]]/[[z=coord]]', {
		region: encodeURIComponent(place.region),
		x: place.x,
		y: place.y,
		z: place.z
	});
}
