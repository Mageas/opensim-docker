import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { readTheme } from '../theme.js';

export interface PageHeaders {
	/** The language of the pages, for the `lang` of <html>. */
	lang: string;
	/** For answers that set none of their own. `no-store` by default: pages show account data. */
	cacheControl?: () => string;
	/** Tells search engines to stay away from every page. */
	noIndex?: boolean;
	/**
	 * Origins of other sites that a form of this one may end on, after its redirects: browsers
	 * check form-action on each of them. Known once the server has its settings, so they
	 * cannot be in the policy of vite.config.ts.
	 */
	formActions?: () => string[];
}

/**
 * Writes the language and the visitor's theme into the page, and sets the security headers
 * of every answer. The Content-Security-Policy header itself comes from the `csp` option in
 * each site's vite.config.ts.
 */
export function secureHeaders(options: PageHeaders): Handle {
	return async ({ event, resolve }) => {
		const theme = readTheme(event.cookies) ?? '';
		const response = await resolve(event, {
			transformPageChunk: ({ html }) =>
				html.replace('%paraglide.lang%', options.lang).replace('%theme%', theme)
		});

		const headers = response.headers;
		if (!headers.has('Cache-Control'))
			headers.set('Cache-Control', options.cacheControl?.() ?? 'no-store');
		headers.set('X-Content-Type-Options', 'nosniff');
		headers.set('X-Frame-Options', 'DENY');
		if (options.noIndex) headers.set('X-Robots-Tag', 'noindex, nofollow');
		headers.set('Referrer-Policy', 'same-origin');
		headers.set('Cross-Origin-Opener-Policy', 'same-origin');
		headers.set('Cross-Origin-Resource-Policy', 'same-origin');
		headers.set(
			'Permissions-Policy',
			'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
		);
		// No includeSubDomains: other services may share the parent domain over plain HTTP.
		if (event.url.protocol === 'https:') {
			headers.set('Strict-Transport-Security', 'max-age=31536000');
		}

		const origins = options.formActions?.() ?? [];
		const policy = headers.get('Content-Security-Policy');
		if (policy && origins.length > 0) {
			headers.set(
				'Content-Security-Policy',
				policy.replace(/form-action [^;]*/, (directive) => `${directive} ${origins.join(' ')}`)
			);
		}
		return response;
	};
}

/** Logs unexpected errors with an id that the error page shows, to find one from the other. */
export const logError: HandleServerError = ({ kind, error, event }) => {
	if (kind !== 'unknown') return;
	const id = crypto.randomUUID();
	console.error(`[error ${id}] ${event.request.method} ${event.url.pathname}`, error);
	return { id };
};
