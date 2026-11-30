import { describe, expect, it } from 'vitest';
import type { Handle } from '@sveltejs/kit/hooks';
import { secureHeaders } from './hooks.js';

type Input = Parameters<Handle>[0];

/** Runs the handle on a page whose answer carries `headers`. */
async function run(handle: Handle, url: string, headers: Record<string, string> = {}) {
	const event = { url: new URL(url), cookies: { get: () => 'dark' } };
	let html = '';
	const response = await handle({
		event,
		resolve: (
			_event: unknown,
			options: { transformPageChunk: (chunk: { html: string }) => string }
		) => {
			html = options.transformPageChunk({
				html: '<html lang="%paraglide.lang%" data-theme="%theme%">'
			});
			return new Response(html, { headers });
		}
	} as unknown as Input);
	return { response, html };
}

describe('secureHeaders', () => {
	it('writes the language and the theme into the page', async () => {
		const { html } = await run(secureHeaders({ lang: 'en' }), 'https://account.example.org/');

		expect(html).toBe('<html lang="en" data-theme="dark">');
	});

	it('keeps pages out of caches unless the answer or the site says otherwise', async () => {
		const url = 'https://account.example.org/';
		const plain = await run(secureHeaders({ lang: 'en' }), url);
		const own = await run(secureHeaders({ lang: 'en' }), url, { 'Cache-Control': 'public' });
		const site = await run(secureHeaders({ lang: 'en', cacheControl: () => 'no-cache' }), url);

		expect(plain.response.headers.get('Cache-Control')).toBe('no-store');
		expect(own.response.headers.get('Cache-Control')).toBe('public');
		expect(site.response.headers.get('Cache-Control')).toBe('no-cache');
	});

	it('asks for HTTPS only on a site served over it', async () => {
		const secure = await run(secureHeaders({ lang: 'en' }), 'https://account.example.org/');
		const tunnel = await run(secureHeaders({ lang: 'en' }), 'http://localhost:3002/');

		expect(secure.response.headers.get('Strict-Transport-Security')).toBe('max-age=31536000');
		expect(tunnel.response.headers.has('Strict-Transport-Security')).toBe(false);
	});

	it('keeps search engines away when asked', async () => {
		const url = 'https://admin.example.org/';
		const hidden = await run(secureHeaders({ lang: 'en', noIndex: true }), url);
		const open = await run(secureHeaders({ lang: 'en' }), url);

		expect(hidden.response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
		expect(open.response.headers.has('X-Robots-Tag')).toBe(false);
	});

	it('lets forms end on the other sites the server names', async () => {
		const policy =
			"default-src 'none'; form-action 'self' https://checkout.stripe.com; base-uri 'none'";
		const handle = secureHeaders({ lang: 'en', formActions: () => ['https://maps.example.org'] });
		const page = await run(handle, 'https://account.example.org/', {
			'Content-Security-Policy': policy
		});
		const none = await run(
			secureHeaders({ lang: 'en', formActions: () => [] }),
			'https://a.example/',
			{
				'Content-Security-Policy': policy
			}
		);

		expect(page.response.headers.get('Content-Security-Policy')).toBe(
			"default-src 'none'; form-action 'self' https://checkout.stripe.com https://maps.example.org; base-uri 'none'"
		);
		expect(none.response.headers.get('Content-Security-Policy')).toBe(policy);
	});
});
