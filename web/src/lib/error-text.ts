import { m } from '#lib/paraglide/messages.js';
import {
	ERROR_CODES,
	NAME_MAX_LENGTH,
	NAME_MIN_LENGTH,
	PASSWORD_MAX_LENGTH,
	PASSWORD_MIN_LENGTH
} from 'shared/account-rules';

/** The shared codes, and those of the portal's own pages. */
export const PORTAL_ERROR_CODES = [
	...ERROR_CODES,
	'name_in_password',
	'password_wrong',
	'signup_closed',
	'balance_mismatch',
	'balance_not_cleared'
] as const;

export type PortalErrorCode = (typeof PORTAL_ERROR_CODES)[number];

const TEXT: Record<PortalErrorCode, () => string> = {
	name_required: () => m.error_name_required(),
	name_two_words: () => m.error_name_two_words(),
	name_length: () => m.error_name_length({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH }),
	name_characters: () => m.error_name_characters(),
	name_taken: () => m.error_name_taken(),
	name_unchanged: () => m.error_name_unchanged(),
	name_change_too_soon: () => m.error_name_change_too_soon(),
	name_change_estate_owner: () => m.error_name_change_estate_owner(),
	password_required: () => m.error_password_required(),
	password_too_short: () => m.error_password_too_short({ min: PASSWORD_MIN_LENGTH }),
	password_too_long: () => m.error_password_too_long({ max: PASSWORD_MAX_LENGTH }),
	password_characters: () => m.error_password_characters(),
	password_contains_name: () => m.error_password_contains_name(),
	password_mismatch: () => m.error_password_mismatch(),
	credentials_invalid: () => m.error_credentials_invalid(),
	account_disabled: () => m.error_account_disabled(),
	account_online: () => m.error_account_online(),
	account_estate_owner: () => m.error_account_estate_owner(),
	account_privileged: () => m.error_account_privileged(),
	rate_limited: () => m.error_rate_limited(),
	name_in_password: () => m.error_name_in_password(),
	password_wrong: () => m.error_password_wrong(),
	signup_closed: () => m.error_signup_closed(),
	balance_mismatch: () => m.error_balance_mismatch(),
	balance_not_cleared: () => m.error_balance_not_cleared()
};

/** The sentence for an error code; nothing for no code, so forms can pass theirs as they are. */
export function errorText(code: PortalErrorCode | undefined): string | undefined {
	return code && TEXT[code]();
}
