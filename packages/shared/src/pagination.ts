/** Pages of a list, numbered from 1, as the `page` parameter of an address gives them. */

/** The page an address asks for: 1 without the parameter, null for anything but a whole number above 0. */
export function readPage(value: string | null): number | null {
	if (value === null) return 1;
	if (!/^[1-9]\d{0,6}$/.test(value)) return null;
	return Number(value);
}

/** How many pages `total` rows fill, at least one so that an empty list still has its page. */
export function pageCount(total: number, perPage: number): number {
	return Math.max(1, Math.ceil(total / perPage));
}
