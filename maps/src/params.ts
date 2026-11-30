import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	/** Metres in a region, as in a viewer's address: whole numbers. */
	coord: (param) => (/^\d{1,5}$/.test(param) ? Number(param) : undefined)
});
