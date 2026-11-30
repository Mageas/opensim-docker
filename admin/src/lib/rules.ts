import { ERROR_CODES } from 'shared/account-rules';

/** Rules of the admin's own forms, for their input attributes and the server's validation. */

/** The Money Server keeps balances in a signed 32-bit INT. */
export const AMOUNT_MAX = 2147483647;

/** What an admin writes about a change of currency, kept short for transactions.description. */
export const REASON_MAX_LENGTH = 200;

/** A message an admin shows in viewers, kept to what an alert box holds. */
export const MESSAGE_MAX_LENGTH = 500;

/** RegionSettings.AgentLimit cannot pass MaxAgents, 100 unless a region's file says more. */
export const AGENT_LIMIT_MAX = 100;

/** Second Life's region names, which viewers lay out for: up to 35 characters. */
export const REGION_NAME_MAX_LENGTH = 35;

/** UserAccounts.Email, a VARCHAR(64) in Latin-1. */
export const EMAIL_MAX_LENGTH = 64;

/** The shared codes, and those of the admin's own forms. */
export const ADMIN_ERROR_CODES = [
	...ERROR_CODES,
	'email_invalid',
	'email_too_long',
	'level_required',
	'confirmation_mismatch',
	'amount_invalid',
	'reason_required',
	'reason_too_long',
	'balance_too_low',
	'money_refused',
	'message_required',
	'message_too_long',
	'limit_invalid',
	'remote_admin_failed',
	'region_name_invalid',
	'region_name_taken',
	'location_invalid',
	'location_taken',
	'port_unavailable',
	'estate_required'
] as const;

export type AdminErrorCode = (typeof ADMIN_ERROR_CODES)[number];
