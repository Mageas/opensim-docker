import { error, fail, redirect } from '@sveltejs/kit';
import type { AdminErrorCode } from '#lib/rules.js';
import { agentLimitForm, messageForm, parseForm, restartForm } from '#lib/server/forms.js';
import {
	getAgents,
	queryRegion,
	RemoteAdminError,
	restartRegion,
	saveOar,
	type RegionAgent,
	type RemoteAdmin
} from 'shared/server/remote-admin';
import { currentRegions, findRegion, type Region } from 'shared/server/regions';
import { recordAction, type ActionRecord } from '#lib/server/audit.js';
import { requireAdmin } from '#lib/server/guards.js';
import { consoleText, kickCommand, onConsole, onRegionConsole } from '#lib/server/regions.js';
import { runtime } from '#lib/server/runtime.js';
import type { Actions, PageServerLoad, RequestEvent } from './$types.js';

const ACTIONS = ['restart', 'message', 'oar', 'limit', 'kick'] as const;
const NOTICES = [...ACTIONS, 'created'] as const;
type Notice = (typeof NOTICES)[number];
type Action = (typeof ACTIONS)[number];

/** The region the page is about, with RemoteAdmin, or a 404. */
async function requireRegion(name: string) {
	const { regions } = runtime();
	if (!regions) error(404, 'The admin has no RemoteAdmin');
	const region = findRegion(await currentRegions(regions.dir), name);
	if (!region) error(404, 'No such region');
	return { region, remoteAdmin: regions.remoteAdmin };
}

export const load: PageServerLoad = async ({ locals, params, url }) => {
	requireAdmin(locals);
	const { region, remoteAdmin } = await requireRegion(params.name);
	// A region that is not running answers neither: the page says so rather than failing.
	const [state, agents] = await Promise.all([
		queryRegion(remoteAdmin, region.id).catch((cause: unknown) => {
			console.error(`[regions] ${region.name} did not answer`, cause);
			return null;
		}),
		getAgents(remoteAdmin, region.id).catch((): RegionAgent[] | null => null)
	]);
	const done = url.searchParams.get('done');
	const notice: Notice | null = NOTICES.find((value) => value === done) ?? null;
	return { region, state, agents, notice };
};

/** What an action did, for the log, or why it did nothing. */
type Outcome =
	| { done: Omit<ActionRecord, 'admin'> }
	| { errors: Partial<Record<string, AdminErrorCode>> }
	| { gone: true };

/** Runs one of the page's forms on the region, logs it, and comes back with its notice. */
async function act(
	event: RequestEvent,
	action: Action,
	run: (region: Region, remoteAdmin: RemoteAdmin, formData: FormData) => Promise<Outcome>
) {
	const admin = requireAdmin(event.locals);
	const { region, remoteAdmin } = await requireRegion(event.params.name);
	const formData = await event.request.formData();
	let outcome: Outcome;
	try {
		outcome = await run(region, remoteAdmin, formData);
	} catch (cause) {
		if (cause instanceof RemoteAdminError) {
			console.error(`[regions] ${action} on ${region.name}`, cause);
			return fail(502, { action, error: 'remote_admin_failed' as const });
		}
		throw cause;
	}
	if ('errors' in outcome) return fail(400, { action, errors: outcome.errors });
	if ('done' in outcome) await recordAction(runtime().db, { admin, ...outcome.done });
	redirect(303, `/regions/${encodeURIComponent(region.name)}?done=${action}`);
}

const target = (region: Region) => ({ id: region.id, name: region.name });

export const actions: Actions = {
	restart: (event) =>
		act(event, 'restart', async (region, remoteAdmin, formData) => {
			const form = parseForm(restartForm, formData);
			if (!form.ok) return { errors: form.errors };
			await restartRegion(remoteAdmin, region.id, form.data.delay);
			return {
				done: {
					kind: 'region.restart',
					target: target(region),
					details: { delay: form.data.delay }
				}
			};
		}),

	message: (event) =>
		act(event, 'message', async (region, remoteAdmin, formData) => {
			const form = parseForm(messageForm, formData);
			if (!form.ok) return { errors: form.errors };
			await onRegionConsole(remoteAdmin, region, [`alert ${consoleText(form.data.message)}`]);
			return {
				done: {
					kind: 'region.message',
					target: target(region),
					details: { message: form.data.message }
				}
			};
		}),

	oar: (event) =>
		act(event, 'oar', async (region, remoteAdmin) => {
			const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
			const file = `backups/${region.name.replace(/[^A-Za-z0-9-]+/g, '_')}-${stamp}.oar`;
			await saveOar(remoteAdmin, region.id, file);
			return { done: { kind: 'region.oar', target: target(region), details: { file } } };
		}),

	limit: (event) =>
		act(event, 'limit', async (region, remoteAdmin, formData) => {
			const form = parseForm(agentLimitForm, formData);
			if (!form.ok) return { errors: form.errors };
			await onRegionConsole(remoteAdmin, region, [`region set agent-limit ${form.data.limit}`]);
			return {
				done: {
					kind: 'region.agent_limit',
					target: target(region),
					details: { limit: form.data.limit }
				}
			};
		}),

	kick: (event) =>
		act(event, 'kick', async (region, remoteAdmin, formData) => {
			const agentId = formData.get('agentId');
			const agent = (await getAgents(remoteAdmin, region.id)).find(
				(candidate) => candidate.id === agentId
			);
			if (!agent) return { gone: true };
			await onConsole(remoteAdmin, [kickCommand(agent.name, 'An administrator logged you out.')]);
			return {
				done: {
					kind: 'avatar.kick',
					target: { id: agent.id, name: agent.name },
					details: { region: region.name }
				}
			};
		})
};
