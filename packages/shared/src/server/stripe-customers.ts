import type { RowDataPacket } from 'mysql2/promise';
import type Stripe from 'stripe';
import type { Queryable } from './db.js';

/** The Stripe customer that each avatar with a saved card has, from the portal's web_customers. */

interface CustomerIdRow extends RowDataPacket {
	customer_id: string;
}

export async function getCustomerId(db: Queryable, userId: string): Promise<string | null> {
	const [rows] = await db.execute<CustomerIdRow[]>(
		'SELECT customer_id FROM web_customers WHERE user_id = :userId',
		{ userId }
	);
	return rows[0]?.customer_id ?? null;
}

/** Keeps the customer's name in Stripe's dashboard in step with the avatar's. */
export async function renameCustomer(
	stripe: Stripe,
	customerId: string,
	name: { firstName: string; lastName: string }
): Promise<void> {
	await stripe.customers.update(customerId, { name: `${name.firstName} ${name.lastName}` });
}

/** Deletes the avatar's Stripe customer, and with it the saved card, once the account is gone. */
export async function deleteCustomer(stripe: Stripe, customerId: string): Promise<void> {
	await stripe.customers.del(customerId);
}
