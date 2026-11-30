import { describe, expect, it } from 'vitest';
import {
	agentLimitForm,
	currencyForm,
	emailForm,
	messageForm,
	restartForm,
	parseForm
} from './forms.js';

const formData = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.append(key, value);
	return data;
};

describe('e-mail form', () => {
	it('takes an address, trimmed, or a blank that removes it', () => {
		expect(parseForm(emailForm, formData({ email: ' ada@example.org ' }))).toEqual({
			ok: true,
			data: { email: 'ada@example.org' }
		});
		expect(parseForm(emailForm, formData({ email: '' }))).toEqual({
			ok: true,
			data: { email: '' }
		});
	});

	it.each(['ada', 'ada@example', 'ada @example.org', 'adé@example.org', 'ada@exa_mple.org'])(
		'refuses %j',
		(email) => {
			expect(parseForm(emailForm, formData({ email }))).toEqual({
				ok: false,
				errors: { email: 'email_invalid' }
			});
		}
	);

	it('refuses more than the 64 characters OpenSim stores', () => {
		const email = `${'a'.repeat(53)}@example.org`;
		expect(email).toHaveLength(65);
		expect(parseForm(emailForm, formData({ email }))).toEqual({
			ok: false,
			errors: { email: 'email_too_long' }
		});
	});
});

describe('currency form', () => {
	it('takes a whole amount and a reason', () => {
		expect(parseForm(currencyForm, formData({ amount: ' 1000 ', reason: ' Welcome ' }))).toEqual({
			ok: true,
			data: { amount: 1000, reason: 'Welcome' }
		});
		expect(
			parseForm(currencyForm, formData({ amount: '2147483647', reason: 'Most there is' })).ok
		).toBe(true);
	});

	it.each(['', '0', '-5', '1.5', '1e3', '012', '2147483648', 'ten'])(
		'refuses the amount %j',
		(amount) => {
			expect(parseForm(currencyForm, formData({ amount, reason: 'x' }))).toEqual({
				ok: false,
				errors: { amount: 'amount_invalid' }
			});
		}
	);

	it('asks for a reason, at most 200 characters', () => {
		expect(parseForm(currencyForm, formData({ amount: '1', reason: '  ' }))).toEqual({
			ok: false,
			errors: { reason: 'reason_required' }
		});
		expect(parseForm(currencyForm, formData({ amount: '1', reason: 'x'.repeat(201) }))).toEqual({
			ok: false,
			errors: { reason: 'reason_too_long' }
		});
	});
});

describe('region forms', () => {
	it('takes a message up to 500 characters', () => {
		expect(parseForm(messageForm, formData({ message: ' Back soon ' }))).toEqual({
			ok: true,
			data: { message: 'Back soon' }
		});
		expect(parseForm(messageForm, formData({ message: ' ' }))).toEqual({
			ok: false,
			errors: { message: 'message_required' }
		});
		expect(parseForm(messageForm, formData({ message: 'x'.repeat(501) }))).toEqual({
			ok: false,
			errors: { message: 'message_too_long' }
		});
	});

	it('takes an avatar limit from 1 to 100', () => {
		expect(parseForm(agentLimitForm, formData({ limit: '100' }))).toEqual({
			ok: true,
			data: { limit: 100 }
		});
		for (const limit of ['0', '101', '4.5', 'many']) {
			expect(parseForm(agentLimitForm, formData({ limit }))).toEqual({
				ok: false,
				errors: { limit: 'limit_invalid' }
			});
		}
	});

	it('takes only the restart delays the page offers', () => {
		expect(parseForm(restartForm, formData({ delay: '120' }))).toEqual({
			ok: true,
			data: { delay: 120 }
		});
		expect(parseForm(restartForm, formData({ delay: '1' })).ok).toBe(false);
	});
});
