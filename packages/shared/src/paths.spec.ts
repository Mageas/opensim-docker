import { describe, expect, it } from 'vitest';
import { localPath } from './paths.js';

describe('localPath', () => {
	const base = new URL('https://account.example.org/login');

	it('keeps a path of the site, with its query', () => {
		expect(localPath('/account', base)).toBe('/account');
		expect(localPath('/maps/pass?to=%2FMa%20Region', base)).toBe('/maps/pass?to=%2FMa%20Region');
		expect(localPath('/Ma%20Region/10/20/30', 'https://maps.example.org')).toBe(
			'/Ma%20Region/10/20/30'
		);
		expect(localPath('https://account.example.org/login', base)).toBe('/login');
	});

	it.each([
		'https://attacker.example/',
		'//attacker.example/path',
		'/\\attacker.example',
		'/.//attacker.example',
		'/./\\attacker.example',
		'/x/..//attacker.example/path?q=1',
		'javascript:alert(1)',
		'http://account.example.org/login'
	])('refuses %j', (value) => {
		expect(localPath(value, base)).toBeNull();
	});

	it('refuses a missing value and anything that is not text', () => {
		for (const value of [null, undefined, '', 42, new Blob(['/account'])])
			expect(localPath(value, base)).toBeNull();
	});
});
