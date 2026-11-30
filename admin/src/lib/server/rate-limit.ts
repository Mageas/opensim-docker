import { PasswordAttempts, RateLimiter } from 'shared/server/rate-limit';

const MINUTE = 60_000;

/** Every login attempt from one address. */
export const loginAttemptsByAddress = new RateLimiter(20, 15 * MINUTE);

/** Wrong passwords on one avatar's login: 5 from one address, 50 from all of them. */
export const loginFailures = new PasswordAttempts(5, 50, 15 * MINUTE);
