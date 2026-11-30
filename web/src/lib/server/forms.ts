import { z } from 'zod';
import {
	currentPassword,
	errorCode,
	newAvatarName,
	newPassword,
	passwordConfirm
} from 'shared/server/forms';

export const changePasswordForm = z
	.object({ currentPassword, password: newPassword, passwordConfirm })
	.superRefine((form, context) => {
		if (form.password !== form.passwordConfirm) {
			context.addIssue({
				code: 'custom',
				path: ['passwordConfirm'],
				message: errorCode('password_mismatch')
			});
		}
	});

export const changeNameForm = z.object({ avatarName: newAvatarName, password: currentPassword });

/** `balance` is the avatar's currency, typed again when it has some: it is lost with the account. */
export const deleteAccountForm = z.object({
	password: currentPassword,
	balance: z.string().optional()
});
