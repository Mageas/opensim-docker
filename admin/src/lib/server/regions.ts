import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from 'shared/server/db';
import { queryRegion, runCommand, type RemoteAdmin } from 'shared/server/remote-admin';
import { runtime } from './runtime.js';

let consoleTurn: Promise<unknown> = Promise.resolve();

/**
 * One caller at a time on the console: its current region is shared state, and a command
 * sent while another call has picked a region would reach that region only. Someone typing
 * at the real console can still come between them.
 */
function takeTurn(work: () => Promise<void>): Promise<void> {
	const turn = consoleTurn.then(work);
	consoleTurn = turn.catch(() => undefined);
	return turn;
}

/** Runs console commands on every region. */
export function onConsole(server: RemoteAdmin, commands: string[]): Promise<void> {
	return takeTurn(async () => {
		for (const command of commands) await runCommand(server, command);
	});
}

/**
 * Runs console commands on one region. `change region` leaves the console on every region
 * when it fails, and the commands would then reach them all: the region is asked for first,
 * which fails when it is not running.
 */
export function onRegionConsole(
	server: RemoteAdmin,
	region: { id: string; name: string },
	commands: string[]
): Promise<void> {
	return takeTurn(async () => {
		await queryRegion(server, region.id);
		await runCommand(server, `change region ${region.name}`);
		try {
			for (const command of commands) await runCommand(server, command);
		} finally {
			await runCommand(server, 'change region root');
		}
	});
}

/** The console ends a command at a line break and groups words between double quotes: a text loses both. */
export const consoleText = (text: string) => text.replace(/["\r\n]+/g, ' ').trim();

/** Logs an avatar out of its viewer, with a message. Names made at the console may hold anything. */
export const kickCommand = (name: string, message: string) =>
	`kick user ${consoleText(name)} ${message}`;

/**
 * Tells the simulator about a change to an account, when the admin has RemoteAdmin. The
 * change is made either way: a failure is only logged, and the simulator learns it later
 * (regions keep accounts for an hour).
 */
export async function tellSimulator(commands: string[]): Promise<void> {
	const { regions } = runtime();
	if (!regions) return;
	try {
		await onConsole(regions.remoteAdmin, commands);
	} catch (cause) {
		console.error('[simulator] could not tell the simulator', commands, cause);
	}
}

interface EstateRow extends RowDataPacket {
	EstateName: string;
}

/** The estates a new region can join. */
export async function listEstates(db: Queryable): Promise<string[]> {
	const [rows] = await db.execute<EstateRow[]>(
		'SELECT EstateName FROM estate_settings WHERE EstateName IS NOT NULL ORDER BY EstateName'
	);
	return rows.map((row) => row.EstateName);
}
