import { randomBytes, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test as base, expect, type Page } from '@playwright/test';
import mysql from 'mysql2/promise';
import { createAccount } from 'shared/server/opensim/accounts';
import type { TestDatabase } from '../support/database.ts';
import { DATABASE_FILE } from './database-file.ts';

export { expect };

export interface Avatar {
	id: string;
	name: string;
	password: string;
}

const PASSWORD = 'purple monkey dishwasher';

/** An avatar of its own for each test, made as the portal makes them, at the given level. */
async function newAvatar(db: mysql.Pool, level: number): Promise<Avatar> {
	const firstName = `E2e${randomBytes(5).toString('hex')}`;
	const account = await createAccount(db, { firstName, lastName: 'Tester', password: PASSWORD });
	await db.execute('UPDATE UserAccounts SET UserLevel = :level WHERE PrincipalID = :id', {
		level,
		id: account.id
	});
	return { id: account.id, name: `${firstName} Tester`, password: PASSWORD };
}

export const test = base.extend<{ root: mysql.Pool; admin: Avatar; resident: Avatar }>({
	// Each test comes from its own address, so one test's rate limits never block another.
	context: async ({ context }, use) => {
		const address = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
		await context.setExtraHTTPHeaders({ 'X-Forwarded-For': address });
		await use(context);
	},
	// eslint-disable-next-line no-empty-pattern -- Playwright fixtures take their dependencies first.
	root: async ({}, use) => {
		const config = JSON.parse(await readFile(DATABASE_FILE, 'utf8')) as TestDatabase;
		const pool = mysql.createPool({
			host: config.host,
			port: config.port,
			database: config.database,
			user: 'root',
			password: config.rootPassword,
			namedPlaceholders: true,
			timezone: 'Z'
		});
		await use(pool);
		await pool.end();
	},
	admin: async ({ root }, use) => {
		await use(await newAvatar(root, 200));
	},
	resident: async ({ root }, use) => {
		await use(await newAvatar(root, 0));
	}
});

export async function fillLogin(page: Page, avatar: { name: string; password: string }) {
	await page.goto('/login');
	await page.getByLabel('Avatar name').fill(avatar.name);
	await page.getByLabel('Password').fill(avatar.password);
	await page.getByRole('button', { name: 'Log in' }).click();
}

export async function logIn(page: Page, avatar: Avatar): Promise<void> {
	await fillLogin(page, avatar);
	await expect(page).toHaveURL('/');
}
