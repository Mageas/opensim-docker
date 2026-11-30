import type { Page } from '@playwright/test';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { expect, signUp, test } from './fixtures.ts';

/** The portal on port 4176 runs with a Money Server, a pretend one, on the same database. */
test.use({ baseURL: 'http://localhost:4176' });

const SYSTEM_ID = '00000000-0000-0000-0000-000000000000';

/** Gives the avatar on the account page that much currency, as the Money Server keeps it. */
async function giveCurrency(page: Page, root: Pool, balance: number): Promise<string> {
	const id = await page.getByText(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/).innerText();
	await root.query('INSERT INTO balances (user, balance, status, type) VALUES (?, ?, 0, 0)', [
		id,
		balance
	]);
	return id;
}

test('an avatar with currency types its exact balance, which goes back to the grid', async ({
	page,
	avatar,
	root
}) => {
	await signUp(page, avatar);
	const id = await giveCurrency(page, root, 1200);

	await page.getByRole('link', { name: 'Delete the account' }).click();
	const balance = page.getByLabel('Type your balance, 1200, to give it up');
	await expect(balance).toHaveAccessibleDescription(/Your currency is lost with the account/);
	await expect(page.getByRole('complementary')).toContainText('Your currency');

	await page.getByLabel('Password').fill(avatar.password);
	await balance.fill('1000');
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(balance).toHaveAccessibleDescription(/Type your balance exactly as shown\./);
	await expect(balance).toBeFocused();
	const [kept] = await root.query<RowDataPacket[]>('SELECT balance FROM balances WHERE user = ?', [
		id
	]);
	expect(kept).toEqual([{ balance: 1200 }]);

	await page.getByLabel('Password').fill(avatar.password);
	await balance.fill('1200');
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(page).toHaveURL('/?done=deleted');

	const [left] = await root.query<RowDataPacket[]>('SELECT balance FROM balances WHERE user = ?', [
		id
	]);
	expect(left).toEqual([{ balance: 0 }]);
	const [moves] = await root.query<RowDataPacket[]>(
		'SELECT receiver, amount, description FROM transactions WHERE sender = ?',
		[id]
	);
	expect(moves).toEqual([{ receiver: SYSTEM_ID, amount: 1200, description: 'Account deleted' }]);
	const [accounts] = await root.query<RowDataPacket[]>(
		'SELECT 1 FROM UserAccounts WHERE PrincipalID = ?',
		[id]
	);
	expect(accounts).toEqual([]);
});

test('an avatar without currency deletes its account with its password alone', async ({
	page,
	avatar,
	root
}) => {
	await signUp(page, avatar);
	await giveCurrency(page, root, 0);

	await page.getByRole('link', { name: 'Delete the account' }).click();
	await expect(page.getByLabel(/Type your balance/)).toHaveCount(0);
	await expect(page.getByRole('complementary')).not.toContainText('Your currency');

	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(page).toHaveURL('/?done=deleted');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the balance is asked for and taken back as a plain form', async ({
		page,
		avatar,
		root
	}) => {
		await signUp(page, avatar);
		const id = await giveCurrency(page, root, 75);

		await page.getByRole('link', { name: 'Delete the account' }).click();
		await page.getByLabel('Password').fill(avatar.password);
		await page.getByRole('button', { name: 'Delete my account' }).click();
		const balance = page.getByLabel('Type your balance, 75, to give it up');
		await expect(balance).toHaveAccessibleDescription(/Type your balance exactly as shown\./);

		await page.getByLabel('Password').fill(avatar.password);
		await balance.fill('75');
		await page.getByRole('button', { name: 'Delete my account' }).click();
		await expect(page).toHaveURL('/?done=deleted');
		const [left] = await root.query<RowDataPacket[]>(
			'SELECT balance FROM balances WHERE user = ?',
			[id]
		);
		expect(left).toEqual([{ balance: 0 }]);
	});
});
