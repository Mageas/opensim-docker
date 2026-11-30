import type { Cookies } from '@sveltejs/kit';
import { localPath } from './paths.js';

/**
 * The visitor's theme choice, kept in a cookie so that the server renders the page in it:
 * no flash of the other theme, and no inline script for the content security policy to
 * allow. Without a choice, the page follows the system. With a cookie domain that covers
 * their hosts, the sites share the choice.
 */

export type Theme = 'light' | 'dark';

const COOKIE = 'theme';
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

export function isTheme(value: unknown): value is Theme {
	return value === 'light' || value === 'dark';
}

export function readTheme(cookies: Cookies): Theme | null {
	const value = cookies.get(COOKIE);
	return isTheme(value) ? value : null;
}

export interface ThemeCookie {
	/** A domain above the sites that share the choice; blank keeps the cookie to this host. */
	domain: string;
	/** Off only for `vite dev`. */
	secure: boolean;
}

/**
 * The domain is left out on a host that is not under it, such as the localhost of an SSH
 * tunnel: a browser refuses a cookie for a domain its page is not part of.
 */
export function saveTheme(
	cookies: Cookies,
	theme: Theme,
	host: string,
	{ domain, secure }: ThemeCookie
): void {
	const options = { path: '/', httpOnly: true, secure, sameSite: 'lax' } as const;
	const shared = domain && (host === domain || host.endsWith(`.${domain}`)) ? domain : undefined;
	// A choice saved before the domain was set would be read first, as the older cookie.
	if (shared) cookies.delete(COOKIE, options);
	cookies.set(COOKIE, theme, { ...options, domain: shared, maxAge: ONE_YEAR_SECONDS });
}

/**
 * The switcher's POST, on any site: saves the choice and gives the page to go back to, the
 * home page when the form names none of this site.
 */
export async function saveThemeChoice(
	event: { request: Request; cookies: Cookies; url: URL },
	cookie: ThemeCookie
): Promise<string> {
	const form = await event.request.formData();
	const theme = form.get('theme');
	if (isTheme(theme)) saveTheme(event.cookies, theme, event.url.hostname, cookie);
	return localPath(form.get('redirectTo'), event.url) ?? '/';
}
