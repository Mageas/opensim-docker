import { m } from '#lib/paraglide/messages.js';
import {
	NAME_MAX_LENGTH,
	NAME_MIN_LENGTH,
	PASSWORD_MAX_LENGTH,
	PASSWORD_MIN_LENGTH
} from 'shared/account-rules';
import {
	AGENT_LIMIT_MAX,
	AMOUNT_MAX,
	EMAIL_MAX_LENGTH,
	MESSAGE_MAX_LENGTH,
	REASON_MAX_LENGTH,
	REGION_NAME_MAX_LENGTH,
	type AdminErrorCode
} from './rules.js';

const TEXT: Record<AdminErrorCode, () => string> = {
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
	email_invalid: () => m.error_email_invalid(),
	email_too_long: () => m.error_email_too_long({ max: EMAIL_MAX_LENGTH }),
	level_required: () => m.error_level_required(),
	confirmation_mismatch: () => m.error_confirmation_mismatch(),
	amount_invalid: () => m.error_amount_invalid({ max: AMOUNT_MAX.toLocaleString('en') }),
	reason_required: () => m.error_reason_required(),
	reason_too_long: () => m.error_reason_too_long({ max: REASON_MAX_LENGTH }),
	balance_too_low: () => m.error_balance_too_low(),
	money_refused: () => m.error_money_refused(),
	message_required: () => m.error_message_required(),
	message_too_long: () => m.error_message_too_long({ max: MESSAGE_MAX_LENGTH }),
	limit_invalid: () => m.error_limit_invalid({ max: AGENT_LIMIT_MAX }),
	remote_admin_failed: () => m.error_remote_admin_failed(),
	region_name_invalid: () => m.error_region_name_invalid({ max: REGION_NAME_MAX_LENGTH }),
	region_name_taken: () => m.error_region_name_taken(),
	location_invalid: () => m.error_location_invalid(),
	location_taken: () => m.error_location_taken(),
	port_unavailable: () => m.error_port_unavailable(),
	estate_required: () => m.error_estate_required()
};

/** The sentence for an error code; nothing for no code, so forms can pass theirs as they are. */
export function errorText(code: AdminErrorCode | undefined): string | undefined {
	return code && TEXT[code]();
}
