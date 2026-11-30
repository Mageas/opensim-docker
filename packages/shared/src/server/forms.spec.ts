import { describe, expect, it } from 'vitest';
import { passwordContainsName } from './forms.js';

describe('passwordContainsName', () => {
	const name = { firstName: 'Ada', lastName: 'Lovelace' };

	it.each(['adalovelace2026', 'ADA LOVELACE rocks', 'ada.lovelace', 'ada_love-lace'])(
		'finds %j',
		(password) => {
			expect(passwordContainsName(password, name)).toBe(true);
		}
	);

	it('ignores one name alone', () => {
		expect(passwordContainsName('lovelace and babbage engines', name)).toBe(false);
	});
});
