import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	/** An OpenSim id, as UserAccounts stores them: lowercase, with dashes. */
	uuid: (param) =>
		/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(param) ? param : undefined
});
