import { describe, expect, it } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
import { isTheme, saveTheme, saveThemeChoice } from './theme.js';

describe('isTheme', () => {
	it('knows light and dark only', () => {
		expect(isTheme('light')).toBe(true);
		expect(isTheme('dark')).toBe(true);
		expect(isTheme('Dark')).toBe(false);
		expect(isTheme('')).toBe(false);
		expect(isTheme(null)).toBe(false);
	});
});

describe('saveTheme', () => {
	function fakeCookies() {
		const calls: { action: string; name: string; options: Record<string, unknown> }[] = [];
		const cookies = {
			set: (name: string, _value: string, options: Record<string, unknown>) =>
				calls.push({ action: 'set', name, options }),
			delete: (name: string, options: Record<string, unknown>) =>
				calls.push({ action: 'delete', name, options })
		} as unknown as Cookies;
		return { cookies, calls };
	}

	it('keeps the cookie to this host without a domain', () => {
		const { cookies, calls } = fakeCookies();
		saveTheme(cookies, 'dark', 'account.example.org', { domain: '', secure: true });

		expect(calls).toMatchObject([{ action: 'set', name: 'theme', options: { domain: undefined } }]);
	});

	it('shares it with the sites under the domain, replacing a choice kept to this host', () => {
		const { cookies, calls } = fakeCookies();
		saveTheme(cookies, 'dark', 'account.world.example.com', {
			domain: 'world.example.com',
			secure: true
		});

		expect(calls).toMatchObject([
			{ action: 'delete', name: 'theme', options: { path: '/' } },
			{ action: 'set', name: 'theme', options: { domain: 'world.example.com' } }
		]);
		expect(calls[0].options).not.toHaveProperty('domain');
	});

	it('keeps it to a host that is not under the domain, which the browser would refuse', () => {
		for (const host of ['localhost', 'notworld.example.com', 'example.com']) {
			const { cookies, calls } = fakeCookies();
			saveTheme(cookies, 'dark', host, { domain: 'world.example.com', secure: true });

			expect(calls).toMatchObject([
				{ action: 'set', name: 'theme', options: { domain: undefined } }
			]);
		}
	});

	function post(fields: Record<string, string>) {
		const body = new FormData();
		for (const [name, value] of Object.entries(fields)) body.set(name, value);
		const url = new URL('https://account.example.org/theme');
		return { request: new Request(url, { method: 'POST', body }), url };
	}

	it('saves the choice of the form and goes back to its page', async () => {
		const { cookies, calls } = fakeCookies();
		const event = { cookies, ...post({ theme: 'dark', redirectTo: '/account' }) };

		expect(await saveThemeChoice(event, { domain: '', secure: true })).toBe('/account');
		expect(calls).toMatchObject([{ action: 'set', name: 'theme' }]);
	});

	it('saves nothing for an unknown theme and goes home for a page of another site', async () => {
		const { cookies, calls } = fakeCookies();
		const event = { cookies, ...post({ theme: 'pink', redirectTo: 'https://attacker.example/' }) };

		expect(await saveThemeChoice(event, { domain: '', secure: true })).toBe('/');
		expect(calls).toEqual([]);
	});
});
