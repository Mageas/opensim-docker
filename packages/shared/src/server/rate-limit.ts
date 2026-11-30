import { isIPv6 } from 'node:net';

/**
 * Counts attempts per key in fixed windows, in memory. Each site runs as one process, so
 * memory is the only store it needs; a restart forgets the counts.
 */
export class RateLimiter {
	readonly #limit: number;
	readonly #windowMs: number;
	readonly #windows = new Map<string, { count: number; resetAt: number }>();

	constructor(limit: number, windowMs: number) {
		this.#limit = limit;
		this.#windowMs = windowMs;
	}

	/** Whether `key` has used up its attempts in the current window. */
	isLimited(key: string, now = Date.now()): boolean {
		const window = this.#windows.get(key);
		return window !== undefined && window.resetAt > now && window.count >= this.#limit;
	}

	/**
	 * Counts one attempt for `key`, or answers false when it has none left. One step, with
	 * nothing awaited between the check and the count: attempts sent together cannot all
	 * pass the check before any of them is counted.
	 */
	take(key: string, now = Date.now()): boolean {
		if (this.isLimited(key, now)) return false;
		const window = this.#windows.get(key);
		if (window === undefined || window.resetAt <= now) {
			this.#sweep(now);
			this.#windows.set(key, { count: 1, resetAt: now + this.#windowMs });
		} else {
			window.count += 1;
		}
		return true;
	}

	/** Forgets the attempts of `key`, after a success. */
	reset(key: string): void {
		this.#windows.delete(key);
	}

	/** Drops ended windows, so keys that stop coming back do not pile up. */
	#sweep(now: number): void {
		if (this.#windows.size < 1000) return;
		for (const [key, window] of this.#windows) {
			if (window.resetAt <= now) this.#windows.delete(key);
		}
	}
}

/**
 * Passwords tried on one account. An attempt is taken before the password is checked and
 * given back once it is right, so only wrong ones stay counted. Each address has a few, and
 * the account has more in all: a stranger's guesses use up its own address long before they
 * close the account to its owner, and guesses spread over many addresses still stop.
 */
export class PasswordAttempts {
	readonly #byAddress: RateLimiter;
	readonly #inAll: RateLimiter;

	constructor(perAddress: number, inAll: number, windowMs: number) {
		this.#byAddress = new RateLimiter(perAddress, windowMs);
		this.#inAll = new RateLimiter(inAll, windowMs);
	}

	/** Counts one attempt on `account` from `address`, or answers false when none is left. */
	take(account: string, address: string, now = Date.now()): boolean {
		const pair = `${account} ${address}`;
		if (this.#byAddress.isLimited(pair, now) || this.#inAll.isLimited(account, now)) return false;
		this.#byAddress.take(pair, now);
		this.#inAll.take(account, now);
		return true;
	}

	/** Forgets the attempts on `account`, after the right password came from `address`. */
	reset(account: string, address: string): void {
		this.#byAddress.reset(`${account} ${address}`);
		this.#inAll.reset(account);
	}
}

/**
 * What a client address counts under: itself for IPv4, its /64 for IPv6. One IPv6
 * subscriber holds a whole /64, and could send each attempt from another address of it.
 */
export function addressKey(address: string): string {
	const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
	if (mapped) return mapped[1];
	if (!isIPv6(address)) return address;

	const [head, tail] = address.split('%')[0].split('::');
	const groups = head ? head.split(':') : [];
	if (tail !== undefined) {
		// "::" stands for the zero groups left out of the eight; a dotted end counts for two.
		const end = tail ? tail.split(':') : [];
		const missing = 8 - groups.length - end.length - (tail.includes('.') ? 1 : 0);
		groups.push(...Array<string>(missing).fill('0'), ...end);
	}
	const prefix = groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16));
	return `${prefix.join(':')}::/64`;
}
