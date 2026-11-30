import { describe, expect, it } from 'vitest';
import { addressKey, PasswordAttempts, RateLimiter } from './rate-limit.js';

describe('RateLimiter', () => {
	it('limits a key after its attempts, until the window ends', () => {
		const limiter = new RateLimiter(3, 1000);
		for (let i = 0; i < 3; i++) expect(limiter.take('a', 0)).toBe(true);
		expect(limiter.take('a', 999)).toBe(false);
		expect(limiter.isLimited('a', 999)).toBe(true);
		expect(limiter.isLimited('a', 1000)).toBe(false);
	});

	it('counts each attempt as it takes it, so a burst cannot pass the limit', () => {
		const limiter = new RateLimiter(5, 1000);
		const taken = Array.from({ length: 200 }, () => limiter.take('a', 0));
		expect(taken.filter(Boolean)).toHaveLength(5);
	});

	it('starts a new window after the last one ends', () => {
		const limiter = new RateLimiter(2, 1000);
		limiter.take('a', 0);
		limiter.take('a', 0);
		expect(limiter.take('a', 1500)).toBe(true);
		expect(limiter.isLimited('a', 1500)).toBe(false);
		limiter.take('a', 1600);
		expect(limiter.isLimited('a', 1600)).toBe(true);
	});

	it('counts keys apart', () => {
		const limiter = new RateLimiter(1, 1000);
		limiter.take('a', 0);
		expect(limiter.isLimited('a', 0)).toBe(true);
		expect(limiter.isLimited('b', 0)).toBe(false);
	});

	it('forgets a key on reset', () => {
		const limiter = new RateLimiter(1, 1000);
		limiter.take('a', 0);
		limiter.reset('a');
		expect(limiter.isLimited('a', 0)).toBe(false);
	});

	it('keeps live windows when it drops ended ones', () => {
		const limiter = new RateLimiter(1, 1000);
		for (let i = 0; i < 1000; i++) limiter.take(`old-${i}`, 0);
		limiter.take('live', 1500);
		// A new window with 1000 keys stored sweeps the ended ones.
		limiter.take('new', 2000);
		expect(limiter.isLimited('old-1', 2000)).toBe(false);
		expect(limiter.isLimited('live', 2000)).toBe(true);
		expect(limiter.isLimited('new', 2000)).toBe(true);
	});
});

describe('PasswordAttempts', () => {
	it('stops an address after its attempts and leaves the account open to others', () => {
		const attempts = new PasswordAttempts(2, 10, 1000);
		expect(attempts.take('account', '203.0.113.1', 0)).toBe(true);
		expect(attempts.take('account', '203.0.113.1', 0)).toBe(true);
		expect(attempts.take('account', '203.0.113.1', 0)).toBe(false);
		expect(attempts.take('account', '203.0.113.2', 0)).toBe(true);
	});

	it('stops every address once the account has had its attempts in all', () => {
		const attempts = new PasswordAttempts(2, 3, 1000);
		expect(attempts.take('account', '203.0.113.1', 0)).toBe(true);
		expect(attempts.take('account', '203.0.113.2', 0)).toBe(true);
		expect(attempts.take('account', '203.0.113.3', 0)).toBe(true);
		expect(attempts.take('account', '203.0.113.4', 0)).toBe(false);
		expect(attempts.take('other', '203.0.113.4', 0)).toBe(true);
	});

	it('forgets the attempts once the password is right', () => {
		const attempts = new PasswordAttempts(1, 1, 1000);
		attempts.take('account', '203.0.113.1', 0);
		attempts.reset('account', '203.0.113.1');
		expect(attempts.take('account', '203.0.113.1', 0)).toBe(true);
	});
});

describe('addressKey', () => {
	it('keeps an IPv4 address as it is, mapped into IPv6 or not', () => {
		expect(addressKey('203.0.113.7')).toBe('203.0.113.7');
		expect(addressKey('::ffff:203.0.113.7')).toBe('203.0.113.7');
	});

	it('counts the addresses of one IPv6 /64 as one', () => {
		expect(addressKey('2001:db8:1:2::1')).toBe('2001:db8:1:2::/64');
		expect(addressKey('2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2::/64');
		expect(addressKey('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64');
	});

	it('fills the groups that "::" leaves out', () => {
		expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
		expect(addressKey('::1')).toBe('0:0:0:0::/64');
		expect(addressKey('::1:2:3:4:5:6')).toBe('0:0:1:2::/64');
		expect(addressKey('::1:2:3:4:192.0.2.1')).toBe('0:0:1:2::/64');
		expect(addressKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
	});

	it('leaves anything that is no address alone', () => {
		expect(addressKey('unknown')).toBe('unknown');
	});
});
