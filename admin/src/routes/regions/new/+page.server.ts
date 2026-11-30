import { error, fail, redirect } from '@sveltejs/kit';
import { AGENT_LIMIT_MAX } from '#lib/rules.js';
import { fieldError } from 'shared/server/forms';
import { newRegionForm, parseForm } from '#lib/server/forms.js';
import { createRegion, RemoteAdminError } from 'shared/server/remote-admin';
import { currentRegions, findRegion, forgetCurrentRegions } from 'shared/server/regions';
import { recordAction } from '#lib/server/audit.js';
import { requireAdmin } from '#lib/server/guards.js';
import { cellTaken, freePorts, nextCell } from '#lib/server/cells.js';
import { listEstates, onRegionConsole } from '#lib/server/regions.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad } from './$types.js';

/** What creating a region needs: RemoteAdmin, the port pool and the regions as they are. */
async function context() {
	const { db, regions } = runtime();
	if (!regions) error(404, 'The admin has no RemoteAdmin');
	const list = await currentRegions(regions.dir);
	return {
		db,
		regions,
		list,
		ports: regions.ports ? freePorts(list, regions.ports) : null,
		host: list.find((region) => region.host)?.host ?? null
	};
}

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals);
	const { db, list, ports, host } = await context();
	return {
		ports,
		host,
		estates: await listEstates(db),
		cell: nextCell(list)
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const admin = requireAdmin(locals);
		const { db, regions, list, ports, host } = await context();
		if (!ports || !host) error(404, 'Region creation is off');

		const formData = await request.formData();
		const values = Object.fromEntries(
			['name', 'x', 'y'].map((key) => {
				const value = formData.get(key);
				return [key, typeof value === 'string' ? value : ''];
			})
		);
		const form = parseForm(newRegionForm, formData);
		if (!form.ok) return fail(400, { values, errors: form.errors });
		const { name, x, y, port, estate } = form.data;

		if (findRegion(list, name)) {
			return fail(409, { values, errors: fieldError(newRegionForm, 'name', 'region_name_taken') });
		}
		if (cellTaken(list, x, y)) {
			return fail(409, { values, errors: fieldError(newRegionForm, 'x', 'location_taken') });
		}
		if (!ports.includes(port)) {
			return fail(409, { values, errors: fieldError(newRegionForm, 'port', 'port_unavailable') });
		}
		if (!(await listEstates(db)).includes(estate)) {
			return fail(409, { values, errors: fieldError(newRegionForm, 'estate', 'estate_required') });
		}

		try {
			await createRegion(regions.remoteAdmin, { name, x, y, port, host, estate });
		} catch (cause) {
			if (cause instanceof RemoteAdminError) {
				console.error(`[regions] could not create ${name}`, cause);
				return fail(502, { values, error: 'remote_admin_failed' as const });
			}
			throw cause;
		}
		forgetCurrentRegions();
		const created = findRegion(await currentRegions(regions.dir), name);
		if (created) {
			// RemoteAdmin leaves a new region's MaxAgents at 0, so its avatar limit could not
			// change until a restart reads the file, where MaxAgents is 100 by default.
			await onRegionConsole(regions.remoteAdmin, created, [
				`region set max-agent-limit ${AGENT_LIMIT_MAX}`
			]).catch((cause: unknown) => {
				console.error(`[regions] could not set ${name}'s max-agent-limit`, cause);
			});
		}
		await recordAction(db, {
			admin,
			kind: 'region.create',
			target: created ? { id: created.id, name } : undefined,
			details: { name, x, y, port }
		});
		redirect(303, `/regions/${encodeURIComponent(name)}?done=created`);
	}
};
