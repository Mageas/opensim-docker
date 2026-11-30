/**
 * Checks for the variables each site declares in its src/env.ts. A missing or invalid value
 * stops the server with the variable's name. `vite build` also runs the app to analyse it,
 * without these values: with `building`, a required value may be blank.
 */
export function envChecks(building: boolean) {
	function required(value: string | undefined): string {
		if (value) return value;
		if (building) return '';
		throw new Error('Value is missing');
	}

	function httpUrl(value: string | undefined): string {
		const url = required(value);
		if (url && !/^https?:\/\/[^\s/]+/.test(url)) throw new Error('Not an http:// or https:// URL');
		return url;
	}

	return {
		required,
		httpUrl,
		/** An http:// or https:// URL, or blank. */
		optionalHttpUrl: (value: string | undefined): string => (value ? httpUrl(value) : ''),
		optional: (value: string | undefined): string => value ?? '',
		port: (value: string | undefined): number => {
			if (!value) return 3306;
			const number = Number(value);
			if (!Number.isInteger(number) || number < 1 || number > 65535)
				throw new Error('Not a port number');
			return number;
		},
		/** true or false, any case; `fallback` when blank. */
		flag:
			(fallback: boolean) =>
			(value: string | undefined): boolean => {
				if (!value) return fallback;
				if (/^true$/i.test(value)) return true;
				if (/^false$/i.test(value)) return false;
				throw new Error('Must be true or false');
			},
		cookieDomain: (value: string | undefined): string => {
			if (value && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(value))
				throw new Error('Not a domain name');
			return value ?? '';
		}
	};
}
