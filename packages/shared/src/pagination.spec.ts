import { describe, expect, it } from 'vitest';
import { pageCount, readPage } from './pagination.js';

describe('readPage', () => {
	it('starts at page 1', () => {
		expect(readPage(null)).toBe(1);
	});

	it('reads a whole number above 0', () => {
		expect(readPage('1')).toBe(1);
		expect(readPage('42')).toBe(42);
	});

	it.each(['', '0', '-1', '1.5', '01', 'two', '1e3', '99999999'])('refuses %j', (value) => {
		expect(readPage(value)).toBeNull();
	});
});

describe('pageCount', () => {
	it('counts full and partial pages', () => {
		expect(pageCount(50, 50)).toBe(1);
		expect(pageCount(51, 50)).toBe(2);
		expect(pageCount(100, 50)).toBe(2);
	});

	it('gives an empty list one page', () => {
		expect(pageCount(0, 50)).toBe(1);
	});
});
