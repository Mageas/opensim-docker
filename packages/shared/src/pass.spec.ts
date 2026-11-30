import { describe, expect, it } from 'vitest';
import { readSigned, sign } from './pass.js';

const now = Date.UTC(2026, 10, 28, 12);
const exp = now / 1000 + 60;

describe('readSigned', () => {
	it('reads the session a ticket names', () => {
		const ticket = sign({ kind: 'ticket', sid: 'abc', exp }, 'secret');

		expect(readSigned(ticket, 'ticket', 'secret', now)).toBe('abc');
	});

	it('refuses another secret, a stale ticket and the other kind', () => {
		const ticket = sign({ kind: 'ticket', sid: 'abc', exp }, 'secret');

		expect(readSigned(ticket, 'ticket', 'other', now)).toBeNull();
		expect(readSigned(ticket, 'ticket', 'secret', exp * 1000)).toBeNull();
		expect(readSigned(ticket, 'pass', 'secret', now)).toBeNull();
	});

	it('refuses a changed payload and anything malformed', () => {
		const [, signature] = sign({ kind: 'pass', sid: 'abc', exp }, 'secret').split('.');
		const forged = Buffer.from(JSON.stringify({ kind: 'pass', sid: 'xyz', exp })).toString(
			'base64url'
		);

		for (const value of [`${forged}.${signature}`, '', 'abc', 'a.b.c', undefined, null])
			expect(readSigned(value, 'pass', 'secret', now)).toBeNull();
	});
});
