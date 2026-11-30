import { error, fail, redirect } from '@sveltejs/kit';
import { fieldError } from 'shared/server/forms';
import { deleteForm, parseForm } from '#lib/server/forms.js';
import {
	deleteRegion,
	getAgents,
	RemoteAdminError,
	type RemoteAdmin
} from 'shared/server/remote-admin';
import {
	currentRegions,
	findRegion,
	forgetCurrentRegions,
	removeRegionSection,
	type Region
} from 'shared/server/regions';
import { recordAction } from '#lib/server/audit.js';
import { requireAdmin } from '#lib/server/guards.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

export type RegionDeletionBlocker = 'occupied' | 'last' | 'stopped';

/** Why the region cannot go, or null when it can. */
async function deletionBlocker(
	remoteAdmin: RemoteAdmin,
	region: Region,
	regions: Region[]
): Promise<RegionDeletionBlocker | null> {
	// Logins need a region to land in.
	if (regions.length <= 1) return 'last';
	// RemoteAdmin only reaches a region the simulator runs; it would not remove a stopped one.
	const agents = await getAgents(remoteAdmin, region.id).catch(() => null);
	if (agents === null) return 'stopped';
	if (agents.length > 0) return 'occupied';
	return null;
}

async function requireRegion(name: string) {
	const { regions } = runtime();
	if (!regions) error(404, 'The admin has no RemoteAdmin');
	const list = await currentRegions(regions.dir);
	const region = findRegion(list, name);
	if (!region) error(404, 'No such region');
	return { region, list, remoteAdmin: regions.remoteAdmin };
}

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals);
	const { region, list, remoteAdmin } = await requireRegion(params.name);
	return { region, blocker: await deletionBlocker(remoteAdmin, region, list) };
};

export const actions: Actions = {
	default: async ({ request, locals, params }) => {
		const admin = requireAdmin(locals);
		const { region, list, remoteAdmin } = await requireRegion(params.name);
		const blocker = await deletionBlocker(remoteAdmin, region, list);
		if (blocker) return fail(409, { blocker });

		const form = parseForm(deleteForm, await request.formData());
		if (!form.ok || form.data.confirmation !== region.name) {
			return fail(400, { errors: fieldError(deleteForm, 'confirmation', 'confirmation_mismatch') });
		}
		try {
			await deleteRegion(remoteAdmin, region);
		} catch (cause) {
			if (cause instanceof RemoteAdminError) {
				console.error(`[regions] could not delete ${region.name}`, cause);
				return fail(502, { error: 'remote_admin_failed' as const });
			}
			throw cause;
		}
		// OpenSim leaves the file of a region it created while running: it would come back at
		// the next start.
		const { regions } = runtime();
		if (regions) {
			await removeRegionSection(regions.dir, region.name).catch((cause: unknown) => {
				console.error(`[regions] could not remove ${region.name} from the Regions folder`, cause);
			});
		}
		forgetCurrentRegions();
		await recordAction(runtime().db, {
			admin,
			kind: 'region.delete',
			target: { id: region.id, name: region.name },
			details: { x: region.x, y: region.y, port: region.port ?? 0 }
		});
		redirect(303, '/regions?done=deleted');
	}
};
