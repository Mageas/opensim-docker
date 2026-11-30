import { RateLimiter } from 'shared/server/rate-limit';

const MINUTE = 60_000;

/** Every login attempt from one address. */
export const loginAttemptsByAddress = new RateLimiter(20, 15 * MINUTE);

/** Wrong passwords on one avatar name, from any address. */
export const loginFailuresByName = new RateLimiter(5, 15 * MINUTE);
