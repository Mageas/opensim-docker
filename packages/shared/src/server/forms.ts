import { z } from 'zod';
import {
	NAME_MAX_LENGTH,
	NAME_MIN_LENGTH,
	PASSWORD_MAX_LENGTH,
	PASSWORD_MIN_LENGTH,
	type ErrorCode
} from '../account-rules.js';

/** Zod messages are error codes; the pages turn them into text. A site checks its own codes the same way. */
export const errorCode = (value: ErrorCode) => value;

/** Characters as viewers count them, so an emoji is one, not two. */
const length = (value: string) => [...value].length;

export interface AvatarName {
	firstName: string;
	lastName: string;
}

/**
 * "First Last", as viewers ask for it. A first or last name never holds a space: viewers
 * split the name on it. Any other check is left to the account lookup, since accounts made
 * from the console may predate the rules for new names.
 */
export const avatarName = z
	.string({ error: errorCode('name_required') })
	.trim()
	.min(1, errorCode('name_required'))
	.refine((value) => length(value) <= 2 * 64 + 1, errorCode('name_length'))
	// UserAccounts stores names in Latin-1: MariaDB would turn any other character into "?".
	.regex(/^[\x20-\x7E\xA0-\xFF]+$/, errorCode('name_characters'))
	.transform((value, context): AvatarName => {
		const parts = value.split(/ +/);
		if (parts.length !== 2) {
			context.addIssue({ code: 'custom', message: errorCode('name_two_words') });
			return z.NEVER;
		}
		return { firstName: parts[0], lastName: parts[1] };
	});

/** A name for a new avatar: ASCII letters and digits, as Second Life names were. */
export const newAvatarName = avatarName.superRefine((name, context) => {
	for (const part of [name.firstName, name.lastName]) {
		if (length(part) < NAME_MIN_LENGTH || length(part) > NAME_MAX_LENGTH) {
			context.addIssue({ code: 'custom', message: errorCode('name_length') });
			return;
		}
		if (!/^[A-Za-z][A-Za-z0-9]*$/.test(part)) {
			context.addIssue({ code: 'custom', message: errorCode('name_characters') });
			return;
		}
	}
});

/** A password typed to prove who you are: never trimmed, checked only for size. */
export const currentPassword = z
	.string({ error: errorCode('password_required') })
	.min(1, errorCode('password_required'))
	.refine((value) => length(value) <= PASSWORD_MAX_LENGTH, errorCode('password_too_long'));

export const newPassword = z
	.string({ error: errorCode('password_required') })
	.min(1, errorCode('password_required'))
	.refine((value) => length(value) >= PASSWORD_MIN_LENGTH, errorCode('password_too_short'))
	.refine((value) => length(value) <= PASSWORD_MAX_LENGTH, errorCode('password_too_long'))
	// Nobody can type these in a viewer's password field.
	.refine((value) => !/\p{Cc}/u.test(value), errorCode('password_characters'));

export const passwordConfirm = z.string({ error: errorCode('password_mismatch') });

/** The avatar's name is the first word an attacker tries (NIST context-specific words). */
export function passwordContainsName(password: string, name: AvatarName): boolean {
	const flat = password.toLowerCase().replace(/[\s._-]/g, '');
	return flat.includes(`${name.firstName}${name.lastName}`.toLowerCase());
}

/** Logging in with an avatar's name and password, on any site. */
export const loginForm = z.object({ avatarName, password: currentPassword });

/** A new avatar's name and password, the password typed twice. */
export const newAccountForm = z
	.object({ avatarName: newAvatarName, password: newPassword, passwordConfirm })
	.superRefine((form, context) => {
		if (passwordContainsName(form.password, form.avatarName)) {
			context.addIssue({
				code: 'custom',
				path: ['password'],
				message: errorCode('password_contains_name')
			});
		}
		if (form.password !== form.passwordConfirm) {
			context.addIssue({
				code: 'custom',
				path: ['passwordConfirm'],
				message: errorCode('password_mismatch')
			});
		}
	});

/** `Code` is the site's own list of codes when its forms answer more than the shared ones. */
export type FieldErrors<T, Code extends string = ErrorCode> = Partial<
	Record<keyof T & string, Code>
>;

/** One field's error, typed like parseForm's errors so that pages read both the same way. */
export function fieldError<T, Code extends string = ErrorCode>(
	_schema: z.ZodType<T>,
	field: keyof T & string,
	error: Code
): FieldErrors<T, Code> {
	return { [field]: error } as FieldErrors<T, Code>;
}

export type ParsedForm<T, Code extends string = ErrorCode> =
	{ ok: true; data: T } | { ok: false; errors: FieldErrors<T, Code> };

/** Reads a submitted form through a schema, keeping the first error code of each field. */
export function parseForm<T extends Record<string, unknown>, Code extends string = ErrorCode>(
	schema: z.ZodType<T>,
	formData: FormData
): ParsedForm<T, Code> {
	const fields: Record<string, FormDataEntryValue> = {};
	for (const [key, value] of formData) fields[key] = value;

	const result = schema.safeParse(fields);
	if (result.success) return { ok: true, data: result.data };

	const errors: Record<string, string> = {};
	for (const issue of result.error.issues) {
		const field = String(issue.path[0] ?? '');
		errors[field] ??= issue.message;
	}
	return { ok: false, errors: errors as FieldErrors<T, Code> };
}
