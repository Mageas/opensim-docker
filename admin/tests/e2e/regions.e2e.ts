import type { Page } from '@playwright/test';
import { expect, logIn, test } from './fixtures.ts';

const ISLAND = '1b2c3d4e-0000-4000-8000-000000000001';

/** A free port at random: the tests beside this one take free ports too, the first one first. */
async function pickPort(page: Page) {
	const ports = await page.getByLabel('UDP port').locator('option').allTextContents();
	await page.getByLabel('UDP port').selectOption(ports[Math.floor(Math.random() * ports.length)]);
}
const STOPPED = '1b2c3d4e-0000-4000-8000-000000000003';

/** What the pretend RemoteAdmin received, for the calls this test made. */
async function remoteCalls(filter: (call: Record<string, unknown>) => boolean) {
	const response = await fetch('http://127.0.0.1:4197/calls');
	return ((await response.json()) as Record<string, unknown>[]).filter(filter);
}

test('the regions come from the Regions folder', async ({ page, admin }) => {
	await logIn(page, admin);
	await page.getByRole('link', { name: 'Regions', exact: true }).click();
	await expect(page).toHaveURL('/regions');
	// Tests beside this one create regions of their own.
	const table = page.getByRole('table', { name: /^\d+ regions$/ });
	await expect(
		table.getByRole('row').filter({ hasText: 'Quiet Bay' }).getByRole('cell')
	).toHaveText(['Quiet Bay', '1001, 1000', '256 by 256 m', '9002', '0']);
	await table.getByRole('link', { name: 'Test Island' }).click();
	await expect(page).toHaveURL('/regions/Test%20Island');
	await expect(page.getByRole('heading', { level: 1, name: 'Test Island' })).toBeVisible();
	await expect(page.getByText('Running', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Regions', exact: true })).toHaveAttribute(
		'aria-current',
		'true'
	);
});

test('an admin logs an avatar out of a region', async ({ page, admin, root }) => {
	await logIn(page, admin);
	await page.goto('/regions/Test%20Island');
	const agents = page.getByRole('table', { name: 'Avatars in the region now' });
	await expect(agents.getByRole('row').nth(1).getByRole('cell').nth(1)).toHaveText('128, 65, 22');
	await agents.getByRole('button', { name: 'Log out Ada Visitor' }).click();
	await expect(page).toHaveURL('/regions/Test%20Island?done=kick');
	await expect(page.getByRole('status')).toHaveText('The avatar is being logged out.');

	expect(
		await remoteCalls(
			(call) => call.command === 'kick user Ada Visitor An administrator logged you out.'
		)
	).not.toHaveLength(0);
	const [rows] = await root.execute(
		"SELECT action FROM admin_actions WHERE admin_id = :id AND action = 'avatar.kick'",
		{ id: admin.id }
	);
	expect(rows).toHaveLength(1);
});

test('a message reaches one region through the console, which then goes back to all', async ({
	page,
	admin
}) => {
	await logIn(page, admin);
	await page.goto('/regions/Test%20Island');
	const form = page.getByRole('form', { name: 'Message to the region' });
	await form.getByRole('button', { name: 'Send the message' }).click();
	await expect(form.getByLabel('Message')).toHaveAccessibleDescription('Write the message.');

	const message = `Closing soon ${Date.now().toString(36)}`;
	await form.getByLabel('Message').fill(`"${message}"`);
	await form.getByRole('button', { name: 'Send the message' }).click();
	await expect(page).toHaveURL('/regions/Test%20Island?done=message');

	const calls = await remoteCalls((call) => call.method === 'admin_console_command');
	const alert = calls.findIndex((call) => call.command === `alert ${message}`);
	expect(alert).toBeGreaterThan(0);
	expect(calls[alert - 1]).toMatchObject({ command: 'change region Test Island' });
	expect(calls[alert + 1]).toMatchObject({ command: 'change region root' });
});

test('an admin restarts a region, sets its limit and saves it', async ({ page, admin }) => {
	await logIn(page, admin);
	await page.goto('/regions/Test%20Island');

	const restart = page.getByRole('form', { name: 'Restart' });
	await restart.getByLabel('In').selectOption('30');
	await restart.getByRole('button', { name: 'Restart the region' }).click();
	await expect(page.getByRole('status')).toHaveText('The restart is on its way.');

	const limit = page.getByRole('form', { name: 'Avatars at once' });
	await limit.getByLabel('Most avatars').fill('500');
	await limit.getByRole('button', { name: 'Save the limit' }).click();
	await expect(limit.getByLabel('Most avatars')).toHaveAccessibleDescription(
		'Enter a whole number from 1 to 100.'
	);
	await limit.getByLabel('Most avatars').fill('80');
	await limit.getByRole('button', { name: 'Save the limit' }).click();
	await expect(page.getByRole('status')).toHaveText('The limit was sent to the simulator.');

	await page.getByRole('button', { name: 'Save an OAR backup' }).click();
	await expect(page.getByRole('status')).toHaveText('The simulator is saving the backup.');

	expect(
		await remoteCalls((call) => call.method === 'admin_restart' && call.region_id === ISLAND)
	).toContainEqual(expect.objectContaining({ milliseconds: 30000 }));
	expect(
		await remoteCalls((call) => call.command === 'region set agent-limit 80')
	).not.toHaveLength(0);
	expect(
		await remoteCalls((call) => call.method === 'admin_save_oar' && call.region_id === ISLAND)
	).toContainEqual(
		expect.objectContaining({
			filename: expect.stringMatching(/^backups\/Test_Island-\d{8}-\d{4}\.oar$/)
		})
	);
});

test('a stopped region gets no console command', async ({ page, admin }) => {
	await logIn(page, admin);
	await page.goto('/regions/Stopped%20Spot');
	await expect(page.getByText('Not answering', { exact: true })).toBeVisible();
	await expect(page.getByText('The simulator did not say who is there.')).toBeVisible();

	const form = page.getByRole('form', { name: 'Message to the region' });
	await form.getByLabel('Message').fill('Hello');
	await form.getByRole('button', { name: 'Send the message' }).click();
	await expect(form.locator('[data-form-alert]')).toHaveText(
		'The simulator did not do it. Its log says why.'
	);
	expect(await remoteCalls((call) => call.command === 'change region Stopped Spot')).toHaveLength(
		0
	);
	expect(
		await remoteCalls((call) => call.method === 'admin_region_query' && call.region_id === STOPPED)
	).not.toHaveLength(0);
});

test('an admin writes to the whole grid', async ({ page, admin }) => {
	await logIn(page, admin);
	await page.goto('/regions');
	await page.getByRole('link', { name: 'Message to the grid' }).click();
	await expect(page).toHaveURL('/broadcast');
	const message = `Maintenance tonight ${Date.now().toString(36)}`;
	await page.getByRole('textbox', { name: 'Message' }).fill(message);
	await page.getByRole('button', { name: 'Send to everyone' }).click();
	await expect(page).toHaveURL('/broadcast?done=sent');
	await expect(page.getByRole('status')).toHaveText('The message was sent.');
	expect(
		await remoteCalls((call) => call.method === 'admin_broadcast' && call.message === message)
	).toHaveLength(1);
});

test('an unknown region is not found', async ({ page, admin }) => {
	await logIn(page, admin);
	const response = await page.goto('/regions/Nowhere');
	expect(response?.status()).toBe(404);
});

test('an admin creates a region on a free port, which the list then shows', async ({
	page,
	admin
}) => {
	await logIn(page, admin);
	await page.goto('/regions');
	await page.getByRole('link', { name: 'Create a region' }).click();
	await expect(page).toHaveURL('/regions/new');
	// East of the easternmost region, which the tests beside this one may have just made.
	await expect(page.getByLabel('East (x)')).toHaveValue(/^\d+$/);
	await expect(page.getByLabel('North (y)')).toHaveValue('1000');
	// 9001 to 9003 are outside the pool: the first free port of 9101-9199 comes first.
	await expect(page.getByLabel('UDP port')).toHaveValue(/^91\d\d$/);

	await page.getByLabel('Name').fill('Test Island');
	await page.getByRole('button', { name: 'Create the region' }).click();
	await expect(page.getByLabel('Name')).toHaveAccessibleDescription(
		'A region already has this name.'
	);

	const name = `New ${Date.now().toString(36)}`;
	await page.getByLabel('Name').fill(name);
	await page.getByLabel('East (x)').fill('1001');
	await page.getByRole('button', { name: 'Create the region' }).click();
	await expect(page.getByLabel('East (x)')).toHaveAccessibleDescription(
		'A region already covers this place.'
	);

	// A place and a port of its own, apart from the tests running beside this one.
	await page.getByLabel('East (x)').fill(String(2000 + Math.floor(Math.random() * 60000)));
	await pickPort(page);
	await page.getByRole('button', { name: 'Create the region' }).click();
	await expect(page).toHaveURL(`/regions/${encodeURIComponent(name)}?done=created`);
	await expect(page.getByRole('status')).toHaveText('The region was created.');
	await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

	expect(await remoteCalls((call) => call.command === `change region ${name}`)).not.toHaveLength(0);
	const created = await remoteCalls(
		(call) => call.method === 'admin_create_region' && call.region_name === name
	);
	expect(created).toEqual([
		expect.objectContaining({
			listen_ip: '0.0.0.0',
			external_address: 'grid.example.org',
			estate_name: 'Test Estate',
			persist: 'true'
		})
	]);
});

test('an admin deletes a region once its name is typed again', async ({ page, admin }) => {
	await logIn(page, admin);
	const name = `Gone ${Date.now().toString(36)}`;
	await page.goto('/regions/new');
	await page.getByLabel('Name').fill(name);
	await page.getByLabel('East (x)').fill(String(2000 + Math.floor(Math.random() * 60000)));
	await pickPort(page);
	await page.getByRole('button', { name: 'Create the region' }).click();
	await expect(page).toHaveURL(`/regions/${encodeURIComponent(name)}?done=created`);

	await page.getByRole('link', { name: 'Delete the region' }).click();
	await expect(page).toHaveURL(`/regions/${encodeURIComponent(name)}/delete`);
	const field = page.getByLabel(`Type ${name} to confirm`);
	await field.fill(name.toLowerCase());
	await page.getByRole('button', { name: 'Delete the region for good' }).click();
	await expect(field).toHaveAccessibleDescription('Type the name exactly as shown.');

	await field.fill(name);
	await page.getByRole('button', { name: 'Delete the region for good' }).click();
	await expect(page).toHaveURL('/regions?done=deleted');
	await expect(page.getByRole('status')).toHaveText('The region was deleted.');
	// The pretend simulator, as OpenSim, left the file of a region it created running.
	await expect(page.getByRole('link', { name })).toHaveCount(0);
	expect(
		await remoteCalls((call) => call.method === 'admin_delete_region' && call.region_name === name)
	).toHaveLength(1);
});

test('a region with avatars in it, or a stopped one, stays', async ({ page, admin }) => {
	await logIn(page, admin);
	const button = page.getByRole('button', { name: 'Delete the region for good' });
	await page.goto('/regions/Test%20Island/delete');
	await expect(page.getByText(/Avatars are in the region/)).toBeVisible();
	await expect(button).toHaveCount(0);
	await page.goto('/regions/Stopped%20Spot/delete');
	await expect(page.getByText(/The simulator does not run this region/)).toBeVisible();
	await expect(button).toHaveCount(0);
});
