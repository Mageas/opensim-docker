import { runtime } from '#lib/server/runtime.js';
import type { LayoutServerLoad } from './$types.js';

export const load: LayoutServerLoad = ({ locals }) => ({
	admin: locals.admin && { firstName: locals.admin.firstName, lastName: locals.admin.lastName },
	gridName: runtime().gridName,
	regionsEnabled: !!runtime().regions
});
