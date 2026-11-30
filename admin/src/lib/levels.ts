/** The values of UserLevel that OpenSim acts on. */

/** Below 0, the simulator refuses the login. */
export const BANNED_LEVEL = -1;
export const RESIDENT_LEVEL = 0;
/** OpenSim makes an account a grid god from here up (allow_grid_gods): they alone get in. */
export const ADMIN_LEVEL = 200;

export type LevelKind = 'banned' | 'resident' | 'admin' | 'other';

export function levelKind(level: number): LevelKind {
	if (level < 0) return 'banned';
	if (level === RESIDENT_LEVEL) return 'resident';
	if (level >= ADMIN_LEVEL) return 'admin';
	return 'other';
}
