import { expect, logIn, logOut, signUp, test } from './fixtures.ts';

test('the home page tells how to connect a viewer', async ({ page }) => {
	await page.goto('/');

	await expect(page).toHaveTitle('Test Grid');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test Grid');
	await expect(page.getByText('http://grid.example.org:9000/')).toBeVisible();
	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link', { name: 'Log in' })).toBeVisible();
	await expect(nav.getByRole('link', { name: 'Create an account' })).toBeVisible();
});

test('the header links to the map of the regions, on its own site', async ({ page }) => {
	await page.goto('/');

	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Map' })
	).toHaveAttribute('href', 'https://maps.example.org');
});

test('the login URI copies to the clipboard', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/');

	await page.getByRole('button', { name: 'Copy the login URI' }).click();

	await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		'http://grid.example.org:9000/'
	);
});

test('a new avatar signs up, logs out and logs back in', async ({ page, avatar }) => {
	await signUp(page, avatar);

	await expect(page.getByRole('status')).toHaveText(
		'Your avatar is ready. Log in with your viewer using this name and password.'
	);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(avatar.name);
	await expect(page.getByText('Not in the grid')).toBeVisible();
	await expect(page.getByRole('definition').filter({ hasText: 'Never' })).toBeVisible();
	const settings = page.getByRole('region', { name: 'Settings' });
	await expect(settings.getByRole('link')).toHaveText([
		'Change the name',
		'Change the password',
		'Delete the account'
	]);
	await expect(settings.getByRole('link', { name: 'Change the name' })).toHaveAccessibleDescription(
		"You can change your avatar's name once a month."
	);
	await expect(page).toHaveTitle('My account · Test Grid');

	await logOut(page);
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Log in' })
	).toBeVisible();

	await logIn(page, avatar);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(avatar.name);
	await expect(page.getByRole('status')).toHaveCount(0);
});

test('signup explains each wrong field and moves focus to the first one', async ({ page }) => {
	await page.goto('/signup');
	await page.getByLabel('Avatar name').fill('Ada');
	await page.getByLabel('Password', { exact: true }).fill('too short');
	await page.getByRole('button', { name: 'Create the account' }).click();

	const name = page.getByLabel('Avatar name');
	await expect(name).toBeFocused();
	await expect(name).toHaveAttribute('aria-invalid', 'true');
	await expect(name).toHaveAccessibleDescription(
		/Enter a first and a last name, separated by a space\./
	);
	await expect(name).toHaveValue('Ada');
	const password = page.getByLabel('Password', { exact: true });
	await expect(password).toHaveAttribute('aria-invalid', 'true');
	await expect(password).toHaveAccessibleDescription(/Use at least 15 characters\./);
});

test('signup refuses two different passwords', async ({ page, avatar }) => {
	await page.goto('/signup');
	await page.getByLabel('Avatar name').fill(avatar.name);
	await page.getByLabel('Password', { exact: true }).fill(avatar.password);
	await page.getByLabel('Confirm the password').fill(`${avatar.password}!`);
	await page.getByRole('button', { name: 'Create the account' }).click();

	const confirm = page.getByLabel('Confirm the password');
	await expect(confirm).toBeFocused();
	await expect(confirm).toHaveAccessibleDescription('The two passwords differ.');
});

test('signup refuses a name that exists, whatever its case', async ({ page, avatar }) => {
	await signUp(page, avatar);
	await logOut(page);

	await page.goto('/signup');
	await page.getByLabel('Avatar name').fill(avatar.name.toLowerCase());
	await page.getByLabel('Password', { exact: true }).fill(avatar.password);
	await page.getByLabel('Confirm the password').fill(avatar.password);
	await page.getByRole('button', { name: 'Create the account' }).click();

	await expect(page.getByLabel('Avatar name')).toHaveAccessibleDescription(
		/An avatar already has this name\./
	);
	await expect(page).toHaveURL('/signup');
});

test('login gives one message for a wrong password and an unknown name', async ({
	page,
	avatar
}) => {
	await signUp(page, avatar);
	await logOut(page);

	for (const [name, password] of [
		[avatar.name, 'not the password at all'],
		['Nobody Here', avatar.password]
	]) {
		await page.goto('/login');
		await page.getByLabel('Avatar name').fill(name);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Log in' }).click();

		const alert = page.getByText('The avatar name or the password is wrong.');
		await expect(alert).toBeVisible();
		await expect(alert).toBeFocused();
		await expect(page).toHaveURL('/login');
	}
});

test('repeated wrong passwords on one name are stopped', async ({ page, avatar }) => {
	await signUp(page, avatar);
	await logOut(page);
	await page.goto('/login');
	await page.getByLabel('Avatar name').fill(avatar.name);

	for (let attempt = 0; attempt < 5; attempt++) {
		await page.getByLabel('Password').fill(`wrong password ${attempt}`);
		await page.getByRole('button', { name: 'Log in' }).click();
		await expect(page.getByText('The avatar name or the password is wrong.')).toBeVisible();
	}
	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Log in' }).click();

	await expect(
		page.getByText('Too many attempts. Wait a few minutes, then try again.')
	).toBeVisible();
	await expect(page).toHaveURL('/login');
});

test('wrong passwords count on the account, however its name is spelled, and by address', async ({
	page,
	context,
	avatar
}) => {
	await signUp(page, avatar);
	await logOut(page);
	const attempt = async (name: string, password: string) => {
		await page.goto('/login');
		await page.getByLabel('Avatar name').fill(name);
		await page.getByLabel('Password').fill(password);
		await page.getByRole('button', { name: 'Log in' }).click();
	};

	for (let guess = 0; guess < 5; guess++) {
		await attempt(avatar.name, `wrong password ${guess}`);
		await expect(page.getByText('The avatar name or the password is wrong.')).toBeVisible();
	}
	// UserAccounts compares without accents: "Téster" is the same account, and the same count.
	await attempt(avatar.name.replace('Tester', 'Téster'), avatar.password);
	await expect(
		page.getByText('Too many attempts. Wait a few minutes, then try again.')
	).toBeVisible();

	// The guesses came from one address: the avatar still logs in from its own.
	await context.setExtraHTTPHeaders({ 'X-Forwarded-For': '10.0.0.255' });
	await attempt(avatar.name, avatar.password);
	await expect(page).toHaveURL('/account');
});

test('an avatar banned from the grid is out of the portal at its next page', async ({
	page,
	avatar,
	root
}) => {
	await signUp(page, avatar);
	const [firstName, lastName] = avatar.name.split(' ');
	await root.execute(
		'UPDATE UserAccounts SET UserLevel = -1 WHERE FirstName = ? AND LastName = ?',
		[firstName, lastName]
	);

	await page.goto('/account/password');
	await expect(page).toHaveURL('/login');
	const [sessions] = await root.execute(
		`SELECT COUNT(*) AS count FROM web_sessions s
		 JOIN UserAccounts a ON a.PrincipalID = s.user_id
		 WHERE a.FirstName = ? AND a.LastName = ?`,
		[firstName, lastName]
	);
	expect(sessions).toEqual([{ count: 0 }]);
});

test('the account pages need a login', async ({ page }) => {
	for (const path of ['/account', '/account/password', '/account/delete']) {
		await page.goto(path);
		await expect(page).toHaveURL('/login');
	}
});

test('a logged-in visitor of the login and signup pages lands on the account', async ({
	page,
	avatar
}) => {
	await signUp(page, avatar);
	for (const path of ['/', '/login', '/signup']) {
		await page.goto(path);
		await expect(page).toHaveURL('/account');
	}
});

test('a new password replaces the old one', async ({ page, avatar }) => {
	await signUp(page, avatar);
	await page.getByRole('link', { name: 'Change the password' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Change the password');

	await page.getByLabel('Current password').fill('not my password');
	await page.getByLabel('New password', { exact: true }).fill('a brand new passphrase');
	await page.getByLabel('Confirm the new password').fill('a brand new passphrase');
	await page.getByRole('button', { name: 'Change the password' }).click();
	const current = page.getByLabel('Current password');
	await expect(current).toBeFocused();
	await expect(current).toHaveAccessibleDescription('The current password is wrong.');

	await current.fill(avatar.password);
	await page.getByLabel('New password', { exact: true }).fill('a brand new passphrase');
	await page.getByLabel('Confirm the new password').fill('a brand new passphrase');
	await page.getByRole('button', { name: 'Change the password' }).click();
	await expect(page).toHaveURL('/account?done=password');
	await expect(page.getByRole('status')).toHaveText(
		'Your password has changed. Use the new one in your viewer.'
	);

	await logOut(page);
	await page.goto('/login');
	await page.getByLabel('Avatar name').fill(avatar.name);
	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByText('The avatar name or the password is wrong.')).toBeVisible();

	await logIn(page, { ...avatar, password: 'a brand new passphrase' });
});

test('a new password ends the other sessions', async ({ browser, page, avatar }) => {
	await signUp(page, avatar);
	const other = await browser.newContext({ extraHTTPHeaders: { 'X-Forwarded-For': '10.200.0.1' } });
	const otherPage = await other.newPage();
	await logIn(otherPage, avatar);

	await page.goto('/account/password');
	await page.getByLabel('Current password').fill(avatar.password);
	await page.getByLabel('New password', { exact: true }).fill('a brand new passphrase');
	await page.getByLabel('Confirm the new password').fill('a brand new passphrase');
	await page.getByRole('button', { name: 'Change the password' }).click();
	await expect(page).toHaveURL('/account?done=password');

	await otherPage.goto('/account');
	await expect(otherPage).toHaveURL('/login');
	await other.close();
});

test('a new name replaces the old one, then waits a month', async ({ page, avatar }) => {
	await signUp(page, avatar);
	await page.getByRole('link', { name: 'Change the name' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Change the name');
	const newName = page.getByLabel('New avatar name');
	const password = page.getByLabel('Password');
	const submit = page.getByRole('button', { name: 'Change the name' });

	await newName.fill('Purple Monkey');
	await password.fill('not my password');
	await submit.click();
	await expect(password).toBeFocused();
	await expect(password).toHaveAccessibleDescription('The current password is wrong.');
	await expect(newName).toHaveValue('Purple Monkey');

	await password.fill(avatar.password);
	await submit.click();
	await expect(newName).toBeFocused();
	await expect(newName).toHaveAccessibleDescription(
		/Your password contains this name\. Pick another name, or change the password first\./
	);

	const renamed = { ...avatar, name: `${avatar.name.split(' ')[0]}x Renamed` };
	await newName.fill(renamed.name);
	await password.fill(avatar.password);
	await submit.click();
	await expect(page).toHaveURL('/account?done=name');
	await expect(page.getByRole('status')).toHaveText(
		'Your avatar has a new name. Use it in your viewer from now on.'
	);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(renamed.name);
	const nameLink = page.getByRole('link', { name: 'Change the name' });
	await expect(nameLink).toHaveAccessibleDescription(/^Next change possible from /);

	await nameLink.click();
	await expect(
		page.getByText(
			/^You changed the name less than a month ago\. The next change is possible from /
		)
	).toBeVisible();
	await expect(page.getByLabel('New avatar name')).toHaveCount(0);

	await logOut(page);
	await page.goto('/login');
	await page.getByLabel('Avatar name').fill(avatar.name);
	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByText('The avatar name or the password is wrong.')).toBeVisible();

	await logIn(page, renamed);
});

test('deleting the account takes the password and removes the avatar', async ({ page, avatar }) => {
	await signUp(page, avatar);
	await page.getByRole('link', { name: 'Delete the account' }).click();
	await expect(page.getByText(`This deletes ${avatar.name} for good`)).toBeVisible();

	await page.getByLabel('Password').fill('not my password');
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(page.getByLabel('Password')).toHaveAccessibleDescription(
		/The current password is wrong\./
	);

	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(page).toHaveURL('/?done=deleted');
	await expect(page.getByRole('status')).toHaveText('Your account has been deleted.');

	await page.goto('/login');
	await page.getByLabel('Avatar name').fill(avatar.name);
	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Log in' }).click();
	await expect(page.getByText('The avatar name or the password is wrong.')).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('signup, logout, login and errors work as plain forms', async ({ page, avatar }) => {
		await page.goto('/signup');
		await page.getByLabel('Avatar name').fill(avatar.name);
		await page.getByRole('button', { name: 'Create the account' }).click();
		await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(
			/Enter the password\./
		);
		await expect(page.getByLabel('Avatar name')).toHaveValue(avatar.name);

		await signUp(page, avatar);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(avatar.name);
		await logOut(page);
		await logIn(page, avatar);
	});
});
