import { expect, test, type Locator, type Page } from '@playwright/test';

const mapOf = (page: Page) =>
	page.getByRole('application', { name: 'Map of the regions, north up' });

const regionOn = (map: Locator, name: string) =>
	map.locator(`svg a[href="/${encodeURIComponent(name)}"]`);

const panel = (page: Page) => page.getByRole('region', { name: 'Places' });
const online = (page: Page) => page.getByRole('region', { name: 'Online now' });
const bubble = (page: Page, name: string) => page.getByRole('group', { name });

async function viewBoxOf(map: Locator): Promise<number[]> {
	const value = await map.locator('svg').first().getAttribute('viewBox');
	return (value ?? '').split(' ').map(Number);
}

/** Screen pixels per map unit: the zoom, whatever the viewport's size. */
async function scaleOf(map: Locator): Promise<number> {
	return map.evaluate((element) => {
		const svg = element.querySelector('svg')!;
		return svg.clientWidth / svg.viewBox.baseVal.width;
	});
}

/** The panel lies over the map: fold it before clicking the regions under it. */
async function foldPanel(page: Page) {
	await page.getByRole('button', { name: 'Hide the panel' }).click();
}

const stat = (page: Page, term: string) =>
	page.getByRole('term').filter({ hasText: term }).locator('xpath=following-sibling::dd');

test('the whole map opens with the regions and the avatars in them', async ({ page }) => {
	await page.goto('/');

	await expect(page).toHaveTitle('Test Grid map');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test Grid map');
	await expect(page.getByText('4 regions · 3 avatars online')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Portal' })).toHaveAttribute(
		'href',
		'https://account.example.org'
	);

	const map = mapOf(page);
	await expect(map).toBeVisible();
	await expect(regionOn(map, 'Ma Region').locator('text.count')).toHaveText('1');
	await expect(regionOn(map, 'Test 001').locator('text.count')).toHaveText('2');
	await expect(regionOn(map, 'Quiet Cove').locator('text.count')).toHaveCount(0);
	// The simulator's tiles, one per cell: Café/Bar 100% has four.
	await expect(map.locator('image')).toHaveCount(7);
	await expect(map.locator('image[href="/api/tiles/1000-1000.jpg"]')).toHaveCount(1);
	// Nothing pinned yet.
	await expect(map.locator('.pin')).toHaveCount(0);

	// The badges can be hidden, to see the tiles alone.
	const avatars = page.getByRole('button', { name: 'Avatars online' });
	await expect(avatars).toHaveAttribute('aria-pressed', 'true');
	await avatars.click();
	await expect(avatars).toHaveAttribute('aria-pressed', 'false');
	await expect(map.locator('text.count')).toHaveCount(0);

	// The occupied regions, the busiest first, then every region, folded away.
	await expect(online(page).getByRole('listitem')).toHaveText([
		/^Test 001\s*2 avatars online$/,
		/^Ma Region\s*1 avatar online$/
	]);
	const all = panel(page).getByRole('group').filter({ hasText: 'All regions (4)' });
	await all.getByText('All regions (4)').click();
	await expect(all.getByRole('link')).toHaveText([
		'Café/Bar 100%',
		'Ma Region',
		'Quiet Cove',
		'Test 001'
	]);
	await all.getByRole('link', { name: 'Quiet Cove' }).click();
	await expect(page).toHaveURL('/Quiet%20Cove');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quiet Cove');
});

test('a click on the map pins the place and gives its address', async ({ page }) => {
	await page.goto('/');
	await foldPanel(page);
	const map = mapOf(page);
	const area = regionOn(map, 'Ma Region').locator('rect.area');
	const box = (await area.boundingBox())!;

	// Near the south-west corner: a few metres east and north of it.
	await page.mouse.click(box.x + box.width * 0.1, box.y + box.height * 0.9);

	await expect(page).toHaveURL(/^http:\/\/localhost:4184\/Ma%20Region\/\d+\/\d+\/25$/);
	const [x, y] = new URL(page.url()).pathname.split('/').slice(2).map(Number);
	expect(x).toBeLessThan(64);
	expect(y).toBeLessThan(64);
	await expect(page).toHaveTitle('Ma Region · Test Grid map');
	await expect(map.locator('.pin')).toHaveCount(1);

	const popup = bubble(page, 'Ma Region');
	await expect(popup.getByRole('link', { name: 'Teleport' })).toHaveAttribute(
		'href',
		`hop://grid.example.org:9000/Ma%20Region/${x}/${y}/25`
	);
	await expect(popup.getByRole('link', { name: 'Create an avatar' })).toHaveAttribute(
		'href',
		'https://account.example.org'
	);

	// Closing the bubble drops the pin and leaves the map where it is; the next click pins again.
	const before = await viewBoxOf(map);
	await popup.getByRole('button', { name: 'Close' }).click();
	await expect(popup).toHaveCount(0);
	await expect(map.locator('.pin')).toHaveCount(0);
	await expect(page).toHaveURL('http://localhost:4184/');
	await expect(page).toHaveTitle('Test Grid map');
	await expect(map).toBeFocused();
	expect(await viewBoxOf(map)).toEqual(before);
	await regionOn(map, 'Test 001').click();
	await expect(page).toHaveURL(/\/Test%20001\/\d+\/\d+\/25$/);
	await expect(bubble(page, 'Test 001')).toBeVisible();

	await page.getByRole('button', { name: 'Show the panel' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test 001');
	const [x2, y2] = new URL(page.url()).pathname.split('/').slice(2).map(Number);
	await expect(stat(page, 'Coordinates')).toHaveText(`${x2}, ${y2}, 25`);
});

test('a place address opens its region in the panel, with live figures', async ({ page }) => {
	await page.clock.install();
	await page.goto('/Ma%20Region/10/200/40');

	await expect(page).toHaveTitle('Ma Region · Test Grid map');
	await expect(page.getByText('Your location')).toBeVisible();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ma Region');
	const location = page.getByRole('region', { name: 'Ma Region' });
	await expect(location.getByText('1 avatar online', { exact: true })).toBeVisible();
	await expect(page.getByRole('term')).toHaveText([
		'Coordinates',
		'Location on the grid',
		'Size',
		'Frames per second',
		'Time dilation',
		'Objects'
	]);
	await expect(stat(page, 'Coordinates')).toHaveText('10, 200, 40');
	await expect(stat(page, 'Location on the grid')).toHaveText('1000, 1000');
	await expect(stat(page, 'Size')).toHaveText('256 × 256 m');
	await expect(stat(page, 'Frames per second')).toHaveText('55');
	await expect(stat(page, 'Time dilation')).toHaveText('0.98');
	await expect(stat(page, 'Objects')).toHaveText('1,203');
	await expect(panel(page).getByRole('link', { name: 'Teleport' })).toHaveAttribute(
		'href',
		'hop://grid.example.org:9000/Ma%20Region/10/200/40'
	);
	await expect(online(page).getByRole('link', { name: 'Ma Region' })).toHaveAttribute(
		'aria-current',
		'page'
	);

	// Every 10 s the figures come again from the region's own endpoint, not the whole page.
	await expect(page.getByText('Refreshes every 10 seconds.')).toBeVisible();
	await page.route('/api/stats/Ma%20Region', (route) =>
		route.fulfill({ json: { avatars: 4, stats: { timeDilation: 0.5, simFps: 30, objects: 1210 } } })
	);
	await page.clock.runFor(10_000);
	await expect(location.getByText('4 avatars online', { exact: true })).toBeVisible();
	await expect(stat(page, 'Frames per second')).toHaveText('30');
	await expect(stat(page, 'Time dilation')).toHaveText('0.5');
	await expect(stat(page, 'Objects')).toHaveText('1,210');
});

test('a region address alone pins its middle, and a point past the edge stays on it', async ({
	page
}) => {
	await page.goto('/test%20001');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test 001');
	await expect(stat(page, 'Coordinates')).toHaveText('128, 128, 25');

	await page.goto('/Ma%20Region/999/5/30');
	await expect(stat(page, 'Coordinates')).toHaveText('255, 5, 30');

	// Coordinates are whole numbers, or the address is not a place.
	expect((await page.goto('/Ma%20Region/1.5/2/3'))?.status()).toBe(404);
});

test('the map starts around a place and loads only the tiles in view', async ({ page }) => {
	await page.goto('/Ma%20Region');
	const map = mapOf(page);
	await expect(map.locator('.pin')).toHaveCount(1);
	await expect(map.locator('image[href="/api/tiles/1000-1000.jpg"]')).toHaveCount(1);
	// Café/Bar 100% lies far to the north-east, out of the first view.
	await expect(map.locator('image[href="/api/tiles/1005-1003.jpg"]')).toHaveCount(0);
});

test('choosing a region elsewhere brings the map to it', async ({ page }) => {
	await page.goto('/Ma%20Region');
	const map = mapOf(page);
	const before = await viewBoxOf(map);

	await online(page).getByRole('link', { name: 'Test 001' }).click();

	await expect(page).toHaveURL('/Test%20001');
	await expect.poll(async () => (await viewBoxOf(map))[0]).toBeGreaterThan(before[0]);
	await expect(bubble(page, 'Test 001')).toBeVisible();
});

test('the buttons and the keyboard move and zoom the map', async ({ page }) => {
	await page.goto('/');
	const map = mapOf(page);
	await expect(map).toHaveAttribute('tabindex', '0');
	const start = await viewBoxOf(map);

	await page.getByRole('button', { name: 'Zoom in' }).click();
	await expect.poll(async () => (await viewBoxOf(map))[2]).toBeLessThan(start[2]);
	await page.getByRole('button', { name: 'Zoom out' }).click();
	await expect.poll(async () => (await viewBoxOf(map))[2]).toBeCloseTo(start[2]);

	await map.focus();
	await page.keyboard.press('ArrowRight');
	await expect.poll(async () => (await viewBoxOf(map))[0]).toBeGreaterThan(start[0]);
	await page.keyboard.press('-');
	await expect.poll(async () => (await viewBoxOf(map))[2]).toBeGreaterThan(start[2]);
	await page.keyboard.press('0');
	await expect.poll(() => viewBoxOf(map)).toEqual(start);
});

test('the wheel zooms the map, which fills the page', async ({ page }) => {
	await page.goto('/');
	await foldPanel(page);
	const map = mapOf(page);
	const start = await scaleOf(map);

	await regionOn(map, 'Test 001').hover();
	await page.mouse.wheel(0, -200);

	await expect.poll(() => scaleOf(map)).toBeGreaterThan(start);
});

test('dragging moves the map without pinning the region under it', async ({ page }) => {
	await page.goto('/');
	await foldPanel(page);
	const map = mapOf(page);
	const start = await viewBoxOf(map);
	const box = (await regionOn(map, 'Test 001').boundingBox())!;

	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2 + 20, { steps: 5 });
	await page.mouse.up();

	await expect(page).toHaveURL('/');
	expect(await viewBoxOf(map)).not.toEqual(start);
	await expect(map.locator('.pin')).toHaveCount(0);
});

test('the panel folds away and comes back', async ({ page }) => {
	await page.goto('/');
	const fold = page.getByRole('button', { name: 'Hide the panel' });
	await expect(fold).toHaveAttribute('aria-expanded', 'true');

	await fold.click();
	const show = page.getByRole('button', { name: 'Show the panel' });
	await expect(show).toHaveAttribute('aria-expanded', 'false');
	await expect(page.getByRole('heading', { level: 1 })).toBeHidden();

	await show.click();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the search suggests regions while typing and opens the one chosen', async ({ page }) => {
	await page.goto('/');
	const search = page.getByRole('combobox', { name: 'Find a region' });
	const list = page.getByRole('listbox', { name: 'Matching regions' });

	await search.fill('e');
	await expect(search).toHaveAttribute('aria-expanded', 'true');
	await expect(list.getByRole('option')).toHaveText([
		'Café/Bar 100% 1004, 1002 · 0 avatars online',
		'Ma Region 1000, 1000 · 1 avatar online',
		'Quiet Cove 1001, 1001 · 0 avatars online',
		'Test 001 1002, 1000 · 2 avatars online'
	]);
	await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByText('4 regions match.')).toBeAttached();

	await search.fill('zzz');
	await expect(page.getByText('No region matches “zzz”.')).toBeVisible();
	await search.press('Enter');
	await expect(page.getByRole('status')).toHaveText('No region is named “zzz”.');

	await search.fill('e');
	await search.press('ArrowDown');
	await search.press('ArrowDown');
	await expect(list.getByRole('option', { name: /^Quiet Cove/ })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await search.press('Enter');
	await expect(page).toHaveURL('/Quiet%20Cove');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quiet Cove');

	await search.fill('test 1');
	await list.getByRole('option', { name: /^Test 001/ }).click();
	await expect(page).toHaveURL('/Test%20001');
});

test('the map runs under the content security policy', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', (message) => {
		// Quiet Cove's busy tile logs a failed load, which is not what this test is about.
		if (message.type() === 'error' && !message.text().includes('502')) errors.push(message.text());
	});
	await page.goto('/');
	await foldPanel(page);
	await page.getByRole('button', { name: 'Zoom in' }).click();
	await page.getByRole('button', { name: 'Zoom out' }).click();
	await regionOn(mapOf(page), 'Test 001').click();
	await expect(bubble(page, 'Test 001')).toBeVisible();

	expect(errors).toEqual([]);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the map shows whole and the links and the search open a region', async ({ page }) => {
		await page.goto('/');
		// A picture only: no widget to announce, and the region lists lead the way.
		await expect(page.getByRole('application')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Zoom in' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Hide the panel' })).toHaveCount(0);

		await online(page).getByRole('link', { name: 'Test 001' }).click();
		await expect(page).toHaveURL('/Test%20001');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test 001');

		await page.getByLabel('Find a region').fill('quiet cove');
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page).toHaveURL('/Quiet%20Cove');

		await page.getByLabel('Find a region').fill('Nowhere');
		await page.getByRole('button', { name: 'Search', exact: true }).click();
		await expect(page).toHaveURL('/?region=Nowhere');
		await expect(page.getByRole('status')).toHaveText('No region is named “Nowhere”.');
	});
});

test('a name with an accent, a slash and a percent sign finds its way', async ({ page }) => {
	const path = '/Caf%C3%A9%2FBar%20100%25';
	await page.goto('/');
	await page.getByText('All regions (4)').click();
	await page.getByRole('link', { name: 'Café/Bar 100%' }).click();
	await expect(page).toHaveURL(path);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Café/Bar 100%');
	await expect(panel(page).getByRole('link', { name: 'Teleport' })).toHaveAttribute(
		'href',
		'hop://grid.example.org:9000/Caf%C3%A9%2FBar%20100%25/256/256/25'
	);
	await expect(stat(page, 'Size')).toHaveText('512 × 512 m');

	// 512 m: two cells each way, drawn with four tiles.
	const map = mapOf(page);
	for (const cell of ['1004-1002', '1005-1002', '1004-1003', '1005-1003'])
		await expect(map.locator(`image[href="/api/tiles/${cell}.jpg"]`)).toHaveCount(1);

	expect((await page.request.get(`/api/stats${path}`)).status()).toBe(200);
});

test('a region without statistics says so', async ({ page }) => {
	await page.goto('/Quiet%20Cove');

	await expect(page.getByText('The region does not answer right now.')).toBeVisible();
	await expect(page.getByRole('term')).toHaveText(['Coordinates', 'Location on the grid', 'Size']);
});

test('an unknown region is not found, over the whole map', async ({ page }) => {
	const response = await page.goto('/Nowhere');

	expect(response?.status()).toBe(404);
	await expect(page.getByText('No region or page has this address.')).toBeVisible();
	await expect(mapOf(page)).toBeVisible();
	await page.getByRole('link', { name: 'Show the whole map' }).click();
	await expect(page).toHaveURL('/');
});

test('a grid with no region yet says so', async ({ page }) => {
	// The maps on port 4185 read an empty regions folder and link to no portal.
	await page.goto('http://localhost:4185/');

	await expect(page.getByText('No region is open yet.')).toBeVisible();
	await expect(page.getByRole('application')).toHaveCount(0);
	await expect(page.getByRole('combobox', { name: 'Find a region' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Portal' })).toHaveCount(0);
});

test('the region figures are served as JSON', async ({ request }) => {
	const response = await request.get('/api/stats/Ma%20Region');
	expect(response.status()).toBe(200);
	expect(await response.json()).toEqual({
		avatars: 1,
		stats: { timeDilation: 0.98, simFps: 55, objects: 1203 }
	});
	expect(await (await request.get('/api/stats/Quiet%20Cove')).json()).toEqual({
		avatars: 0,
		stats: null
	});
	expect((await request.get('/api/stats/Nowhere')).status()).toBe(404);
});

test('map tiles come from the simulator', async ({ request }) => {
	const tile = await request.get('/api/tiles/1000-1000.jpg');
	expect(tile.status()).toBe(200);
	expect(tile.headers()['content-type']).toBe('image/jpeg');
	expect(tile.headers()['cache-control']).toBe('public, max-age=3600');

	// Only cells that hold a region.
	expect((await request.get('/api/tiles/1001-1000.jpg')).status()).toBe(404);
	expect((await request.get('/api/tiles/1000.jpg')).status()).toBe(404);
	expect((await request.get('/api/tiles/..%2F..%2Fetc-passwd.jpg')).status()).toBe(404);

	expect((await request.get('/api/tiles/1001-1001.jpg')).status()).toBe(502);
});

test('pages carry the security headers', async ({ request }) => {
	const response = await request.get('/');

	const headers = response.headers();
	expect(headers['content-security-policy']).toContain("default-src 'none'");
	expect(headers['x-frame-options']).toBe('DENY');
	expect(headers['x-content-type-options']).toBe('nosniff');
	expect(headers['cache-control']).toBe('no-cache');
});

test('the theme switch keeps the choice and leaves the map where it is', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/Ma%20Region/10/20/25');
	const html = page.locator('html');
	await expect(html).toHaveAttribute('data-theme', '');

	await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await expect(page).toHaveURL('/Ma%20Region/10/20/25');
	await expect(page.getByRole('button', { name: 'Switch to the light theme' })).toBeVisible();

	// The server renders the next page in the theme chosen, from the cookie.
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	expect((await page.context().cookies()).find((cookie) => cookie.name === 'theme')?.value).toBe(
		'dark'
	);
});

test.describe('with LOGIN_REQUIRED', () => {
	/** The maps on port 4186 send visitors to the pretend portal on 4187 for a pass. */
	const PRIVATE = 'http://localhost:4186';

	test('a visitor goes to the portal and comes back to the page asked for', async ({ page }) => {
		await page.goto(`${PRIVATE}/Ma%20Region/10/20/25`);

		await expect(page).toHaveURL(`${PRIVATE}/Ma%20Region/10/20/25`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ma Region');
		await expect(mapOf(page)).toBeVisible();
		const tile = await page.request.get(`${PRIVATE}/api/tiles/1000-1000.jpg`);
		expect(tile.status()).toBe(200);
		expect(tile.headers()['cache-control']).toBe('private, max-age=3600');

		// Logging out of the portal closes the map: the next page asks the portal again.
		await page.goto('http://127.0.0.1:4187/logout');
		expect((await page.request.get(`${PRIVATE}/api/stats/Ma%20Region`)).status()).toBe(401);
		const response = await page.request.get(`${PRIVATE}/`, { maxRedirects: 0 });
		expect(response.status()).toBe(303);
		expect(response.headers().location).toBe('http://127.0.0.1:4187/maps/pass?to=%2F');
	});

	test('tiles and figures answer 401 without a pass, the health check does not', async ({
		request
	}) => {
		expect((await request.get(`${PRIVATE}/api/tiles/1000-1000.jpg`)).status()).toBe(401);
		expect((await request.get(`${PRIVATE}/api/stats/Ma%20Region`)).status()).toBe(401);
		expect((await request.get(`${PRIVATE}/api/health`)).status()).toBe(200);
	});

	test('a forged or stale ticket is refused', async ({ request }) => {
		for (const ticket of ['forged', 'eyJraW5kIjoidGlja2V0In0.abc']) {
			const response = await request.get(`${PRIVATE}/api/pass?ticket=${ticket}`, {
				maxRedirects: 0
			});
			expect(response.status()).toBe(403);
		}
	});

	test('the pass only leads back into the map', async ({ page }) => {
		await page.goto(`${PRIVATE}/`);
		await expect(mapOf(page)).toBeVisible();
		const portal = new URL('http://127.0.0.1:4187/maps/pass');
		portal.searchParams.set('to', 'https://evil.example/');

		await page.goto(portal.href);

		await expect(page).toHaveURL(`${PRIVATE}/`);
	});
});
