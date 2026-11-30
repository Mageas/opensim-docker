import { z } from 'zod';
import {
	AGENT_LIMIT_MAX,
	AMOUNT_MAX,
	EMAIL_MAX_LENGTH,
	MESSAGE_MAX_LENGTH,
	REASON_MAX_LENGTH,
	REGION_NAME_MAX_LENGTH,
	type AdminErrorCode
} from '#lib/rules.js';
import { ADMIN_LEVEL, BANNED_LEVEL, RESIDENT_LEVEL } from '#lib/levels.js';
import {
	newAvatarName,
	newPassword,
	parseForm as parseShared,
	passwordConfirm
} from 'shared/server/forms';

/** The forms of the admin's change pages, on top of the shared fields. */

/** Zod messages are error codes; the pages turn them into text. */
const errorCode = (value: AdminErrorCode) => value;

/** Reads a submitted form, its errors as the admin's codes. */
export const parseForm = <T extends Record<string, unknown>>(
	schema: z.ZodType<T>,
	formData: FormData
) => parseShared<T, AdminErrorCode>(schema, formData);

export const renameForm = z.object({ avatarName: newAvatarName });

export const setPasswordForm = z
	.object({ password: newPassword, passwordConfirm })
	.superRefine((form, context) => {
		if (form.password !== form.passwordConfirm) {
			context.addIssue({
				code: 'custom',
				path: ['passwordConfirm'],
				message: errorCode('password_mismatch')
			});
		}
	});

/** OpenSim stores the address in Latin-1, without checking it: keep to plain ASCII. */
const EMAIL = /^[\x21-\x3F\x41-\x7E]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/;

/** An avatar's e-mail address; blank removes it. */
export const emailForm = z.object({
	email: z
		.string()
		.trim()
		.max(EMAIL_MAX_LENGTH, errorCode('email_too_long'))
		.refine((value) => value === '' || EMAIL.test(value), errorCode('email_invalid'))
});

/** The three levels an admin gives: banned, resident or admin. */
export const levelForm = z.object({
	level: z
		.enum([String(BANNED_LEVEL), String(RESIDENT_LEVEL), String(ADMIN_LEVEL)], {
			error: errorCode('level_required')
		})
		.transform(Number)
});

/** The avatar's name, typed again before its deletion. */
export const deleteForm = z.object({ confirmation: z.string().trim() });

/** Currency an admin adds or removes, and why. */
export const currencyForm = z.object({
	amount: z
		.string({ error: errorCode('amount_invalid') })
		.trim()
		.regex(/^[1-9]\d{0,9}$/, errorCode('amount_invalid'))
		.transform(Number)
		.refine((amount) => amount <= AMOUNT_MAX, errorCode('amount_invalid')),
	reason: z
		.string({ error: errorCode('reason_required') })
		.trim()
		.min(1, errorCode('reason_required'))
		.max(REASON_MAX_LENGTH, errorCode('reason_too_long'))
});

/** A message to show in the viewers of a region or of the whole grid. */
export const messageForm = z.object({
	message: z
		.string({ error: errorCode('message_required') })
		.trim()
		.min(1, errorCode('message_required'))
		.max(MESSAGE_MAX_LENGTH, errorCode('message_too_long'))
});

/** How many avatars a region takes at once. */
export const agentLimitForm = z.object({
	limit: z
		.string({ error: errorCode('limit_invalid') })
		.trim()
		.regex(/^[1-9]\d{0,2}$/, errorCode('limit_invalid'))
		.transform(Number)
		.refine((limit) => limit <= AGENT_LIMIT_MAX, errorCode('limit_invalid'))
});

/** The delays a restart can wait, in seconds, for the avatars in the region to leave. */
export const RESTART_DELAYS = [30, 120, 300] as const;

export const restartForm = z.object({
	delay: z.enum(RESTART_DELAYS.map(String) as [string, ...string[]]).transform(Number)
});

/**
 * A region name for the section header of a Regions file and for viewers: no brackets,
 * quotes, comment or equal signs, which would break the file.
 */
const REGION_NAME = new RegExp(
	`^[A-Za-z0-9](?:[A-Za-z0-9 '-]{0,${REGION_NAME_MAX_LENGTH - 2}}[A-Za-z0-9])?$`
);

const cellCoordinate = z
	.string({ error: errorCode('location_invalid') })
	.trim()
	.regex(/^\d{1,5}$/, errorCode('location_invalid'))
	.transform(Number)
	.refine((value) => value <= 65535, errorCode('location_invalid'));

/** A new region: name, location in map cells, port and estate. */
export const newRegionForm = z.object({
	name: z
		.string({ error: errorCode('region_name_invalid') })
		.trim()
		.regex(REGION_NAME, errorCode('region_name_invalid')),
	x: cellCoordinate,
	y: cellCoordinate,
	port: z
		.string({ error: errorCode('port_unavailable') })
		.regex(/^\d{1,5}$/, errorCode('port_unavailable'))
		.transform(Number),
	estate: z.string({ error: errorCode('estate_required') }).min(1, errorCode('estate_required'))
});
