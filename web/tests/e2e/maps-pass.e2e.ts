import { expect, logOut, signUp, test, type Avatar } from './fixtures.ts';
import type { Page } from '@playwright/test';

/** The map of the e2e servers, which no test reaches: the pass is read from the address. */
const MAPS = 'https://maps.example.org';

/** The login form on the page already open, which may carry where to go next. */
async function submitLogin(page: Page, avatar: Avatar) {
	await page.getByLabel('Avatar name').fill(avatar.name);
	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Log in' }).click();
}

test('a map that needs a login gets a pass once the avatar has logged in', async ({
	page,
	avatar
}) => {
	await signUp(page, avatar);
	await logOut(page);

	await page.goto('/maps/pass?to=%2FMa%2520Region%2F10%2F20%2F25');
	await expect(page).toHaveURL(/^http:\/\/localhost:4174\/login\?next=/);
	// The map itself is not running: read the portal's redirect to it.
	const pass = page.waitForResponse((response) => response.url().includes('/maps/pass'));
	await submitLogin(page, avatar);

	const back = new URL((await pass).headers().location);
	expect(back.origin + back.pathname).toBe(`${MAPS}/api/pass`);
	expect(back.searchParams.get('to')).toBe('/Ma%20Region/10/20/25');
	expect(back.searchParams.get('ticket')).toMatch(/^[\w-]+\.[\w-]+$/);

	// Already logged in, the portal sends the avatar straight back, and only into the map.
	const again = await page.request.get('/maps/pass?to=https%3A%2F%2Fevil.example%2F', {
		maxRedirects: 0
	});
	expect(again.status()).toBe(303);
	expect(new URL(again.headers().location).searchParams.get('to')).toBe('/');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the login form itself goes on to the map', async ({ page, avatar }) => {
		await signUp(page, avatar);
		await logOut(page);

		await page.goto('/maps/pass?to=%2F');
		// Browsers check the page's form-action on each redirect that follows its form: a
		// blocked one never asks the map for anything.
		const toTheMap = page.waitForRequest((request) => request.url().startsWith(MAPS));
		await submitLogin(page, avatar);

		expect((await toTheMap).url()).toMatch(/\/api\/pass\?ticket=[\w-]+\.[\w-]+&to=%2F$/);
	});
});

test('the login page goes on only to a page of the portal', async ({ page, avatar }) => {
	await signUp(page, avatar);
	await logOut(page);

	await page.goto('/login?next=https%3A%2F%2Fevil.example%2F');
	await submitLogin(page, avatar);

	await expect(page).toHaveURL('/account');
});

test('without a map that needs a login, there is no pass to get', async ({ request }) => {
	expect((await request.get('http://localhost:4175/maps/pass')).status()).toBe(404);
});
