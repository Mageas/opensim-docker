import { describe, expect, it } from 'vitest';
import { readSigned } from 'shared/pass';
import { signTicket } from './maps-pass.js';

describe('signTicket', () => {
	it('gives the map a ticket for the session, good for a minute', () => {
		const now = Date.UTC(2026, 10, 28, 12);
		const ticket = signTicket('abc123', 'secret', now);

		expect(readSigned(ticket, 'ticket', 'secret', now + 59_000)).toBe('abc123');
		expect(readSigned(ticket, 'ticket', 'secret', now + 60_000)).toBeNull();
		expect(readSigned(ticket, 'pass', 'secret', now)).toBeNull();
	});
});
