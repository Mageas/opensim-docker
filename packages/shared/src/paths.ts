/**
 * A path of the site at `base`, with its query, from an address or a form field. Null for
 * anything else, another site above all: whatever redirects to it never leaves the site.
 */
export function localPath(value: unknown, base: URL | string): string | null {
	if (typeof value !== 'string' || value === '') return null;
	try {
		const site = new URL(base);
		const target = new URL(value, site);
		return target.origin === site.origin ? target.pathname + target.search : null;
	} catch {
		return null;
	}
}
