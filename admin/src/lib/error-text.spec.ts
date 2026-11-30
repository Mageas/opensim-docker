import { describe, expect, it } from 'vitest';
import { ADMIN_ERROR_CODES } from './rules.js';
import { errorText } from './error-text.js';

describe('errorText', () => {
	it.each(ADMIN_ERROR_CODES)('has a sentence for %s', (code) => {
		const text = errorText(code);
		expect(text).toMatch(/^[A-Z].*\.$/);
		expect(text).not.toContain('{');
	});
});
