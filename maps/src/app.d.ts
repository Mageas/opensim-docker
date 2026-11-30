declare global {
	namespace App {
		interface Error {
			message: string;
			/** Shown to the visitor and logged with the error, to find one in the other. */
			id?: string;
		}
	}
}

export {};
