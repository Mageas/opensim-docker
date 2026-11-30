import { authenticate } from 'shared/server/opensim/accounts';
import { expect, logIn, test } from './fixtures.ts';

test('the list finds an avatar by the start of its name and opens it', async ({
	page,
	admin,
	resident
}) => {
	await logIn(page, admin);
	await page.getByRole('link', { name: 'Avatars', exact: true }).click();
	await expect(page).toHaveURL('/users');
	await expect(page.getByRole('heading', { level: 1, name: 'Avatars' })).toBeVisible();

	const [firstName, lastName] = resident.name.split(' ');
	const search = page.getByRole('searchbox', { name: 'Find an avatar' });
	for (const query of [firstName, `${firstName} ${lastName.slice(0, 3)}`]) {
		await search.fill(query);
		await page.getByRole('button', { name: 'Search' }).click();
		const table = page.getByRole('table', {
			name: `Avatars whose name starts with ${query}, page 1 of 1`
		});
		await expect(table.getByRole('row')).toHaveCount(2);
		await expect(table.getByRole('row').nth(1).getByRole('cell').nth(1)).toHaveText('Resident');
		await expect(page.getByText('1 avatar', { exact: true })).toBeVisible();
	}

	await page.getByRole('link', { name: resident.name }).click();
	await expect(page).toHaveURL(`/users/${resident.id}`);
	await expect(page.getByRole('heading', { level: 1, name: resident.name })).toBeVisible();
	await expect(page.getByText('Resident', { exact: true })).toBeVisible();
	await expect(page.getByText('Not in the grid', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Avatars', exact: true })).toHaveAttribute(
		'aria-current',
		'true'
	);

	const account = page.getByRole('region', { name: 'Account' });
	await expect(account.getByRole('term')).toHaveText([
		'Avatar UUID',
		'E-mail',
		'Member since',
		'Last login',
		'Estate',
		'Card for purchases',
		'Balance'
	]);
	await expect(account.getByRole('definition')).toHaveText([
		resident.id,
		'None',
		/\d{4}/,
		'Never',
		'None',
		'None',
		'Not known to the Money Server yet'
	]);
	await expect(page.getByText('No purchase yet.')).toBeVisible();
	await expect(page.getByText('The avatar still has its first name.')).toBeVisible();
});

test('a search that matches nobody says so', async ({ page, admin }) => {
	await logIn(page, admin);
	await page.goto('/users?q=Nobodyhere');
	await expect(page.getByText("No avatar's name starts with Nobodyhere.")).toBeVisible();
	await expect(page.getByText('0 avatars', { exact: true })).toBeVisible();
	await expect(page.getByRole('searchbox', { name: 'Find an avatar' })).toHaveValue('Nobodyhere');
});

test("an avatar's page shows its level, purchases and former names", async ({
	page,
	admin,
	resident,
	root
}) => {
	await root.execute('UPDATE UserAccounts SET UserLevel = -1 WHERE PrincipalID = :id', {
		id: resident.id
	});
	await root.execute(
		`INSERT INTO web_purchases (id, user_id, amount, price_cents, status, created_at, updated_at)
		 VALUES (:id, :userId, 1000, 400, 'credited', '2026-11-20 10:00:00', '2026-11-20 10:00:00')`,
		{ id: `pi_e2e_${resident.id}`, userId: resident.id }
	);
	await root.execute(
		`INSERT INTO web_name_changes
		   (user_id, old_first_name, old_last_name, new_first_name, new_last_name, changed_at)
		 VALUES (:userId, 'Old', 'Name', :first, :last, '2026-11-21 09:30:00')`,
		{ userId: resident.id, first: resident.name.split(' ')[0], last: 'Tester' }
	);

	await logIn(page, admin);
	await page.goto(`/users/${resident.id}`);
	await expect(page.getByText('Banned', { exact: true })).toBeVisible();

	const purchases = page.getByRole('table', { name: /^Currency bought on the portal/ });
	await expect(purchases.getByRole('row').nth(1).getByRole('cell')).toHaveText([
		'Nov 20, 2026, 10:00 AM',
		'1,000',
		'€4.00',
		'Credited'
	]);
	const names = page.getByRole('table', { name: /^Names changed on the portal/ });
	await expect(names.getByRole('row').nth(1).getByRole('cell')).toHaveText([
		'Nov 21, 2026, 9:30 AM',
		'Old Name',
		resident.name
	]);

	await page.goto(`/users/${admin.id}`);
	await expect(page.getByText('Admin', { exact: true })).toBeVisible();
});

test('an unknown avatar is not found', async ({ page, admin }) => {
	await logIn(page, admin);
	for (const address of ['/users/00000000-0000-0000-0000-000000000000', '/users/not-an-id']) {
		const response = await page.goto(address);
		expect(response?.status()).toBe(404);
		await expect(page.getByText('This page does not exist.')).toBeVisible();
	}
});

test('an admin creates an avatar, which the activity logs', async ({
	page,
	admin,
	resident,
	root
}) => {
	await logIn(page, admin);
	await page.goto('/users');
	await page.getByRole('link', { name: 'Create an avatar' }).click();
	await expect(page).toHaveURL('/users/new');

	const name = `E2enew${Date.now().toString(36)} Created`;
	const password = 'seven green tables by the sea';
	const fill = async (avatarName: string, confirm: string) => {
		await page.getByLabel('Avatar name').fill(avatarName);
		await page.getByLabel('Password', { exact: true }).fill(password);
		await page.getByLabel('Confirm the password').fill(confirm);
		await page.getByRole('button', { name: 'Create the avatar' }).click();
	};

	await fill(resident.name, password);
	const nameField = page.getByLabel('Avatar name');
	await expect(nameField).toHaveAccessibleDescription(/An avatar already has this name\./);
	await expect(nameField).toBeFocused();

	await fill(name, `${password}!`);
	await expect(page.getByLabel('Confirm the password')).toHaveAccessibleDescription(
		'The two passwords differ.'
	);

	await fill(name, password);
	await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}\?done=created$/);
	await expect(page.getByRole('status')).toHaveText('The avatar was created.');
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	await expect(page.getByText('Resident', { exact: true })).toBeVisible();

	const id = page.url().split('/users/')[1].split('?')[0];
	const [rows] = await root.execute(
		'SELECT admin_id, admin_name, action, target_name FROM admin_actions WHERE target_id = :id',
		{ id }
	);
	expect(rows).toEqual([
		{ admin_id: admin.id, admin_name: admin.name, action: 'avatar.create', target_name: name }
	]);
});

test('an admin renames an avatar, without the monthly limit', async ({
	page,
	admin,
	resident,
	root
}) => {
	// A change on the portal yesterday: the avatar itself would wait a month.
	await root.execute(
		`INSERT INTO web_name_changes
		   (user_id, old_first_name, old_last_name, new_first_name, new_last_name, changed_at)
		 VALUES (:userId, 'Old', 'Name', 'Any', 'Name', NOW() - INTERVAL 1 DAY)`,
		{ userId: resident.id }
	);
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}`);
	await page.getByRole('link', { name: 'The name' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/name`);
	const field = page.getByLabel('New avatar name');
	await expect(field).toHaveValue(resident.name);

	await page.getByRole('button', { name: 'Rename the avatar' }).click();
	await expect(field).toHaveAccessibleDescription(/This is already the avatar's name\./);

	await field.fill(admin.name);
	await page.getByRole('button', { name: 'Rename the avatar' }).click();
	await expect(field).toHaveAccessibleDescription(/An avatar already has this name\./);

	const newName = `E2eren${Date.now().toString(36)} Renamed`;
	await field.fill(newName);
	await page.getByRole('button', { name: 'Rename the avatar' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}?done=renamed`);
	await expect(page.getByRole('status')).toHaveText('The avatar was renamed.');
	await expect(page.getByRole('heading', { level: 1, name: newName })).toBeVisible();

	const [rows] = await root.execute(
		'SELECT action, target_name, details FROM admin_actions WHERE target_id = :id',
		{ id: resident.id }
	);
	expect(rows).toEqual([
		{
			action: 'avatar.rename',
			target_name: newName,
			details: { from: resident.name, to: newName }
		}
	]);
});

test('an avatar in the grid keeps its name', async ({ page, admin, resident, root }) => {
	await root.execute("INSERT INTO GridUser (UserID, Online) VALUES (:id, 'true')", {
		id: resident.id
	});
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}/name`);
	await expect(
		page.getByText('The avatar is in the grid. Wait until it logs out, then try again.')
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Rename the avatar' })).toHaveCount(0);
});

test('an admin sets a password, which ends the portal sessions', async ({
	page,
	admin,
	resident,
	root
}) => {
	await root.execute(
		`INSERT INTO web_sessions (id, user_id, created_at, expires_at)
		 VALUES (SHA2(UUID(), 256), :id, NOW(), NOW() + INTERVAL 1 DAY)`,
		{ id: resident.id }
	);
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}`);
	await page.getByRole('link', { name: 'The password' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/password`);

	const [firstName, lastName] = resident.name.split(' ');
	const set = async (password: string, confirm = password) => {
		await page.getByLabel('New password', { exact: true }).fill(password);
		await page.getByLabel('Confirm the new password').fill(confirm);
		await page.getByRole('button', { name: 'Set the password' }).click();
	};

	await set(`${firstName}${lastName} forever`);
	await expect(page.getByLabel('New password', { exact: true })).toHaveAccessibleDescription(
		/Do not put the avatar name in the password\./
	);
	await set('short');
	await expect(page.getByLabel('New password', { exact: true })).toHaveAccessibleDescription(
		/Use at least 15 characters\./
	);

	const password = 'a brand new password for today';
	await set(password);
	await expect(page).toHaveURL(`/users/${resident.id}?done=password`);
	await expect(page.getByRole('status')).toHaveText(
		"The password was changed. The avatar's portal sessions ended."
	);

	expect(await authenticate(root, firstName, lastName, password)).toMatchObject({ ok: true });
	const [sessions] = await root.execute(
		'SELECT COUNT(*) AS count FROM web_sessions WHERE user_id = :id',
		{ id: resident.id }
	);
	expect(sessions).toEqual([{ count: 0 }]);
	const [actions] = await root.execute('SELECT action FROM admin_actions WHERE target_id = :id', {
		id: resident.id
	});
	expect(actions).toEqual([{ action: 'avatar.password' }]);
});

test('an admin sets and removes an e-mail', async ({ page, admin, resident, root }) => {
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}`);
	await page.getByRole('link', { name: 'The e-mail' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/email`);

	const field = page.getByRole('textbox', { name: 'E-mail' });
	await field.fill('not an address');
	await page.getByRole('button', { name: 'Save the e-mail' }).click();
	await expect(field).toHaveAccessibleDescription(
		/Enter an e-mail address such as name@example\.com\./
	);
	await expect(field).toBeFocused();

	await field.fill('resident@example.org');
	await page.getByRole('button', { name: 'Save the e-mail' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}?done=email`);
	await expect(page.getByRole('status')).toHaveText('The e-mail was saved.');
	await expect(
		page.getByRole('region', { name: 'Account' }).getByText('resident@example.org')
	).toBeVisible();

	await page.getByRole('link', { name: 'The e-mail' }).click();
	await expect(field).toHaveValue('resident@example.org');
	await field.fill('');
	await page.getByRole('button', { name: 'Save the e-mail' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}?done=email`);

	const [rows] = await root.execute('SELECT Email FROM UserAccounts WHERE PrincipalID = :id', {
		id: resident.id
	});
	expect(rows).toEqual([{ Email: '' }]);
});

test('an admin bans an avatar, which ends its portal sessions', async ({
	page,
	admin,
	resident,
	root
}) => {
	await root.execute(
		`INSERT INTO web_sessions (id, user_id, created_at, expires_at)
		 VALUES (SHA2(UUID(), 256), :id, NOW(), NOW() + INTERVAL 1 DAY)`,
		{ id: resident.id }
	);
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}`);
	await page.getByRole('link', { name: 'The level' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/level`);
	const levels = page.getByRole('group', { name: 'Level' });
	await expect(levels.getByRole('radio', { name: /^Resident/ })).toBeChecked();

	await levels.getByRole('radio', { name: /^Banned/ }).check();
	await page.getByRole('button', { name: 'Save the level' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}?done=level`);
	await expect(page.getByRole('status')).toHaveText('The level was saved.');
	await expect(page.getByText('Banned', { exact: true })).toBeVisible();

	const [sessions] = await root.execute(
		'SELECT COUNT(*) AS count FROM web_sessions WHERE user_id = :id',
		{ id: resident.id }
	);
	expect(sessions).toEqual([{ count: 0 }]);
	const [actions] = await root.execute(
		'SELECT action, details FROM admin_actions WHERE target_id = :id',
		{ id: resident.id }
	);
	expect(actions).toEqual([{ action: 'avatar.level', details: { from: 0, to: -1 } }]);
	const calls = (await (await fetch('http://127.0.0.1:4197/calls')).json()) as {
		command?: string;
	}[];
	expect(calls).toContainEqual(
		expect.objectContaining({
			command: `kick user ${resident.name} You are banned from this grid.`
		})
	);
	expect(calls).toContainEqual(expect.objectContaining({ command: 'reset user cache' }));

	await page.getByRole('link', { name: 'The level' }).click();
	await levels.getByRole('radio', { name: /^Admin/ }).check();
	await page.getByRole('button', { name: 'Save the level' }).click();
	await expect(page.getByText('Admin', { exact: true })).toBeVisible();
});

test("an admin's own level stays as it is", async ({ page, admin }) => {
	await logIn(page, admin);
	await page.goto(`/users/${admin.id}/level`);
	await expect(
		page.getByText(
			'Your own level stays as it is: another admin changes it, so the grid always keeps one.'
		)
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Save the level' })).toHaveCount(0);
});

test('an admin deletes an avatar after typing its name', async ({
	page,
	admin,
	resident,
	root
}) => {
	await logIn(page, admin);
	await page.goto(`/users/${resident.id}`);
	await page.getByRole('link', { name: 'Delete the avatar' }).click();
	await expect(page).toHaveURL(`/users/${resident.id}/delete`);

	const field = page.getByLabel(`Type ${resident.name} to confirm`);
	await field.fill(resident.name.toUpperCase());
	await page.getByRole('button', { name: 'Delete the avatar for good' }).click();
	await expect(field).toHaveAccessibleDescription('Type the name exactly as shown.');
	await expect(field).toBeFocused();

	await field.fill(resident.name);
	await page.getByRole('button', { name: 'Delete the avatar for good' }).click();
	await expect(page).toHaveURL('/users?done=deleted');
	await expect(page.getByRole('status')).toHaveText('The avatar was deleted.');

	const [accounts] = await root.execute('SELECT 1 FROM UserAccounts WHERE PrincipalID = :id', {
		id: resident.id
	});
	expect(accounts).toEqual([]);
	const [actions] = await root.execute(
		'SELECT action, target_name FROM admin_actions WHERE target_id = :id',
		{ id: resident.id }
	);
	expect(actions).toEqual([{ action: 'avatar.delete', target_name: resident.name }]);
});

test('the admin says why an avatar cannot be deleted', async ({ page, admin, resident, root }) => {
	await logIn(page, admin);
	const button = page.getByRole('button', { name: 'Delete the avatar for good' });

	await page.goto(`/users/${admin.id}/delete`);
	await expect(page.getByText('You cannot delete your own avatar from here.')).toBeVisible();
	await expect(button).toHaveCount(0);

	await root.execute(
		"INSERT INTO web_customers (user_id, customer_id, payment_method_id) VALUES (:id, 'cus_e2e', 'pm_e2e')",
		{ id: resident.id }
	);
	await page.goto(`/users/${resident.id}/delete`);
	await expect(page.getByText(/The avatar has a saved card/)).toBeVisible();
	await expect(button).toHaveCount(0);

	await root.execute("INSERT INTO GridUser (UserID, Online) VALUES (:id, 'true')", {
		id: resident.id
	});
	await page.reload();
	await expect(page.getByText(/The avatar is in the grid/)).toBeVisible();
	await expect(button).toHaveCount(0);
});
