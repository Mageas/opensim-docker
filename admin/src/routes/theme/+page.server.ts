import { redirect } from '@sveltejs/kit';
import { runtime } from '#lib/server/runtime.js';
import { dev } from '$app/env';
import { saveThemeChoice } from 'shared/theme';
import type { Actions, PageServerLoad } from './$types.js';

/** Only takes the switcher's POST; a visit goes home. */
export const load: PageServerLoad = () => {
	redirect(303, '/');
};

export const actions: Actions = {
	default: async (event) => {
		const cookie = { domain: runtime().themeCookieDomain, secure: !dev };
		redirect(303, await saveThemeChoice(event, cookie));
	}
};
