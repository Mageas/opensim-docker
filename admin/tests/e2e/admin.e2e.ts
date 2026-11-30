import { changePassword } from 'shared/server/opensim/accounts';
import { expect, fillLogin, logIn, test } from './fixtures.ts';

test('a visitor only finds the login page', async ({ page }) => {
	const response = await page.goto('/');
	await expect(page).toHaveURL('/login');
	expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
	expect(response?.headers()['cache-control']).toBe('no-store');
	await expect(page.getByRole('heading', { level: 1, name: 'Log in' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Activity', exact: true })).toHaveCount(0);

	await page.goto('/actions');
	await expect(page).toHaveURL('/login');
});

test('the login answers a resident and a wrong password alike', async ({ page, resident }) => {
	await fillLogin(page, resident);
	const alert = page.locator('[data-form-alert]');
	await expect(alert).toHaveText('The avatar name or the password is wrong.');
	await expect(alert).toBeFocused();
	await expect(page).toHaveURL('/login');

	await fillLogin(page, { name: resident.name, password: 'not the password at all' });
	await expect(alert).toHaveText('The avatar name or the password is wrong.');
});

test('the login points at a malformed name', async ({ page }) => {
	await fillLogin(page, { name: 'Onlyonename', password: 'whatever it is' });
	const field = page.getByLabel('Avatar name');
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(field).toHaveAccessibleDescription(
		/Enter a first and a last name, separated by a space\./
	);
	await expect(field).toBeFocused();
});

test('an admin logs in, sees the overview and logs out', async ({ page, admin }) => {
	await logIn(page, admin);
	await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
	await expect(page.getByText(`Logged in as ${admin.name}.`)).toBeVisible();
	const figures = page.getByRole('region', { name: 'The grid now' });
	await expect(figures.getByRole('term')).toHaveText(['Avatars', 'In the grid']);
	await expect(figures.getByRole('definition').first()).toHaveText(/^\d[\d,]*$/);

	await page.getByRole('button', { name: 'Log out' }).click();
	await expect(page).toHaveURL('/login');
	await page.goto('/');
	await expect(page).toHaveURL('/login');
});

test('an admin whose level goes down is out at the next page', async ({ page, admin, root }) => {
	await logIn(page, admin);
	await root.execute('UPDATE UserAccounts SET UserLevel = 0 WHERE PrincipalID = :id', {
		id: admin.id
	});
	await page.getByRole('link', { name: 'Activity', exact: true }).click();
	await expect(page).toHaveURL('/login');
});

test('an admin whose password changes is out at the next page', async ({ page, admin, root }) => {
	await logIn(page, admin);
	await changePassword(root, admin.id, 'a password set somewhere else');
	await page.getByRole('link', { name: 'Activity', exact: true }).click();
	await expect(page).toHaveURL('/login');

	await logIn(page, { ...admin, password: 'a password set somewhere else' });
	await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
});

test('the activity lists the actions page by page, newest first', async ({ page, admin }) => {
	await logIn(page, admin);
	await page.getByRole('link', { name: 'Activity', exact: true }).click();
	await expect(page).toHaveURL('/actions');
	await expect(page.getByRole('link', { name: 'Activity', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);

	// The 60 seeded actions come first; the tests running beside this one add theirs after.
	const table = page.getByRole('table', { name: /^Admin actions, page 1 of \d+$/ });
	const rows = table.getByRole('row');
	await expect(rows).toHaveCount(51);
	await expect(table.getByRole('columnheader')).toHaveText([
		'When',
		'Admin',
		'Action',
		'On',
		'Details'
	]);
	const newest = rows.nth(1).getByRole('cell');
	await expect(newest).toHaveText([
		'Nov 1, 2099, 1:00 PM',
		'Seed Admin',
		'Renamed',
		'Avatar 60',
		'Was Avatar 59'
	]);
	await expect(newest.first().locator('time')).toHaveAttribute(
		'datetime',
		'2099-11-01T13:00:00.000Z'
	);

	const pages = page.getByRole('navigation', { name: 'Pages' });
	await expect(pages.getByRole('link', { name: 'Previous page' })).toHaveCount(0);
	await pages.getByRole('link', { name: 'Next page' }).click();

	await expect(page).toHaveURL('/actions?page=2');
	const second = page.getByRole('table', { name: /^Admin actions, page 2 of \d+$/ });
	await expect(second.getByRole('row').nth(1).getByRole('cell').nth(3)).toHaveText('Avatar 10');
	await expect(second.getByRole('row').nth(10).getByRole('cell').nth(3)).toHaveText('Avatar 01');
	await pages.getByRole('link', { name: 'Previous page' }).click();
	await expect(page).toHaveURL('/actions');
});

test('a page of the activity past the end is not found', async ({ page, admin }) => {
	await logIn(page, admin);
	for (const address of ['/actions?page=999', '/actions?page=0', '/actions?page=two']) {
		const response = await page.goto(address);
		expect(response?.status()).toBe(404);
		await expect(page.getByText('This page does not exist.')).toBeVisible();
	}
});

test('the health check answers while the database does', async ({ request }) => {
	const response = await request.get('/health');
	expect(response.status()).toBe(200);
	expect(await response.text()).toBe('ok\n');
});
