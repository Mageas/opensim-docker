import { PasswordAttempts, RateLimiter } from 'shared/server/rate-limit';

const MINUTE = 60_000;

/** Every login attempt from one address. */
export const loginAttemptsByAddress = new RateLimiter(20, 15 * MINUTE);

/** Wrong passwords on one avatar's login: 5 from one address, 50 from all of them. */
export const loginFailures = new PasswordAttempts(5, 50, 15 * MINUTE);

/** Every account creation attempt from one address. */
export const signupAttemptsByAddress = new RateLimiter(10, 60 * MINUTE);

/** Wrong current passwords on one account, when changing the password or deleting it. */
export const passwordFailuresByAccount = new RateLimiter(5, 15 * MINUTE);

/** Every password that viewers' purchases send from one address, right or wrong. */
export const purchaseAttemptsByAddress = new RateLimiter(20, 15 * MINUTE);

/**
 * Wrong passwords on one avatar's purchases. Counted apart from the account's own pages: a
 * purchase names the avatar by its id, which anyone in the grid can read, so a stranger's
 * guesses must not lock the avatar out of its password or name change.
 */
export const purchaseFailures = new PasswordAttempts(5, 50, 15 * MINUTE);
