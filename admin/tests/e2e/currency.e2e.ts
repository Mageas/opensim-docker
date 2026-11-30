import { expect, logIn, test } from './fixtures.ts';

test('an admin adds and removes currency, which the history and log keep', async ({
	page,
	admin,
	resident,
	root
}) => {
	await root.execute('INSERT INTO balances (user, balance, status, type) VALUES (:id, 500, 0, 0)', {
		id: resident.id
	});
	await logIn(page, admin);
	await page.goto(`/users?q=${encodeURIComponent(resident.name)}`);
	await expect(
		page.getByRole('row').filter({ hasText: resident.name }).getByRole('cell').last()
	).toHaveText('500');

	await page.goto(`/users/${resident.id}`);
	await page.getByRole('link', { name: 'The currency' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/currency`);
	await expect(page.getByText('Balance: 500')).toBeVisible();
	await expect(page.getByText('No transfer yet.')).toBeVisible();

	const add = page.getByRole('form', { name: 'Add' });
	await add.getByLabel('Amount').fill('1000');
	await add.getByLabel('Reason').fill('Welcome gift');
	await add.getByRole('button', { name: 'Add the currency' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/currency?done=added`);
	await expect(page.getByRole('status')).toHaveText('The currency was added.');
	await expect(page.getByText('Balance: 1,500')).toBeVisible();
	await expect(add.getByLabel('Amount')).toHaveValue('');
	await expect(add.getByLabel('Reason')).toHaveValue('');
	const history = page.getByRole('table', { name: /^Transfers that went through/ });
	await expect(history.getByRole('row').nth(1).getByRole('cell')).toHaveText([
		/\d{4}/,
		'+1,000',
		'The grid',
		'Gift',
		'Admin: Welcome gift'
	]);

	const remove = page.getByRole('form', { name: 'Remove' });
	await remove.getByLabel('Amount').fill('2000');
	await remove.getByLabel('Reason').fill('Too much');
	await remove.getByRole('button', { name: 'Remove the currency' }).click();
	await expect(remove.locator('[data-form-alert]')).toHaveText('The avatar has less than that.');
	await expect(remove.getByLabel('Reason')).toHaveValue('Too much');

	await remove.getByLabel('Amount').fill('300');
	await remove.getByLabel('Reason').fill('Correction');
	await remove.getByRole('button', { name: 'Remove the currency' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/currency?done=removed`);
	await expect(page.getByText('Balance: 1,200')).toBeVisible();

	const [actions] = await root.execute(
		'SELECT action, details FROM admin_actions WHERE target_id = :id ORDER BY id',
		{ id: resident.id }
	);
	expect(actions).toEqual([
		{
			action: 'currency.add',
			details: { amount: 1000, reason: 'Welcome gift', before: 500, after: 1500 }
		},
		{
			action: 'currency.remove',
			details: { amount: 300, reason: 'Correction', before: 1500, after: 1200 }
		}
	]);

	await page.goto(`/users/${resident.id}/delete`);
	await expect(
		page.getByText('The avatar still has currency. Remove it first, from The currency.')
	).toBeVisible();
});

test('the currency forms point at a wrong amount and a missing reason', async ({
	page,
	admin,
	resident,
	root
}) => {
	await root.execute('INSERT INTO balances (user, balance, status, type) VALUES (:id, 0, 0, 0)', {
		id: resident.id
	});
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}/currency`);
	const add = page.getByRole('form', { name: 'Add' });
	await add.getByLabel('Amount').fill('0');
	await add.getByRole('button', { name: 'Add the currency' }).click();
	await expect(add.getByLabel('Amount')).toHaveAccessibleDescription(
		'Enter a whole number from 1 to 2,147,483,647.'
	);
	await expect(add.getByLabel('Reason')).toHaveAccessibleDescription(
		/Say why, for the activity log\./
	);
	await expect(add.getByLabel('Amount')).toBeFocused();
});

test('an avatar the Money Server does not know cannot get currency', async ({
	page,
	admin,
	resident
}) => {
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}/currency`);
	await expect(page.getByText(/The Money Server does not know this avatar yet/)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Add the currency' })).toHaveCount(0);
});
