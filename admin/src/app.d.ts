import type { Session, SessionUser } from 'shared/server/sessions';

declare global {
	namespace App {
		interface Error {
			message: string;
			/** Shown to the admin and logged with the error, to find one in the other. */
			id?: string;
		}
		interface Locals {
			admin: SessionUser | null;
			session: Session | null;
		}
	}
}

export {};
