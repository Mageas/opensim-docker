import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { countAvatarsByRegion } from 'shared/server/regions';
import { useDatabase } from './support.ts';

describe('countAvatarsByRegion', () => {
	const { db, root } = useDatabase();

	async function addGridUser(lastRegionId: string, online: string, userId = randomUUID()) {
		await (
			await root()
		).query('INSERT INTO GridUser (UserID, LastRegionID, Online) VALUES (?, ?, ?)', [
			userId,
			lastRegionId,
			online
		]);
	}

	it('counts the avatars marked online, by the region they last entered', async () => {
		const plaza = randomUUID();
		const harbour = randomUUID();
		// OpenSim writes "True" and "False"; the other spellings come from older versions.
		await addGridUser(plaza, 'True');
		await addGridUser(plaza, 'true');
		await addGridUser(plaza, 'False');
		await addGridUser(harbour.toUpperCase(), 'True');
		// A Hypergrid visitor's UserID carries its home grid.
		await addGridUser(harbour, 'True', `${randomUUID()};http://elsewhere.example:8002/;Visitor`);
		await addGridUser(randomUUID(), 'false');

		const counts = await countAvatarsByRegion(db);

		expect(counts.get(plaza)).toBe(2);
		expect(counts.get(harbour)).toBe(2);
	});

	it('leaves out a region nobody is in', async () => {
		const empty = randomUUID();
		await addGridUser(empty, 'False');

		const counts = await countAvatarsByRegion(db);

		expect(counts.has(empty)).toBe(false);
	});
});
