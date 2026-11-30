/**
 * A path of the site at `base`, with its query, from an address or a form field. Null for
 * anything else, another site above all: whatever redirects to it never leaves the site.
 */
export function localPath(value: unknown, base: URL | string): string | null {
	if (typeof value !== 'string' || value === '') return null;
	try {
		const site = new URL(base);
		const target = new URL(value, site);
		if (target.origin !== site.origin) return null;
		// "/.//host" is a path of this site that reads "//host": a browser given it as a
		// redirect would leave for that host.
		return target.pathname.startsWith('//') ? null : target.pathname + target.search;
	} catch {
		return null;
	}
}
