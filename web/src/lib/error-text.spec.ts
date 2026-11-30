import { describe, expect, it } from 'vitest';
import { errorText, PORTAL_ERROR_CODES } from './error-text.js';

describe('errorText', () => {
	it.each(PORTAL_ERROR_CODES)('has a sentence for %s', (code) => {
		const text = errorText(code);
		expect(text).toMatch(/^[A-Z].*\.$/);
		expect(text).not.toContain('{');
	});
});
