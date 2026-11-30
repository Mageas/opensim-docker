import { createHash } from 'node:crypto';
import http from 'node:http';
import type { RowDataPacket } from 'mysql2/promise';
import type { Queryable } from './db.js';
import { methodCall, parseMethodResponse, type XmlRpcStruct } from './xmlrpc.js';

/** The DTL/NSL Money Server, on the Docker network (the `money` service). */
export interface MoneyServer {
	url: string;
	/** MoneyScriptAccessKey in its MoneyServer.ini. */
	scriptKey: string;
}

/** MoneyScriptIPaddress in the MoneyServer.ini that opensim/docker-entrypoint.sh writes. */
const SCRIPT_SALT = 'opensim-web';

/** TransactionType.BuyMoney in the DTL/NSL module. */
export const BUY_MONEY = 5010;

/**
 * TransactionType.Gift: what an admin gives or takes, and what an avatar gives up when it
 * deletes its account, told from purchases in the history.
 */
export const GIFT = 5001;

/** The sender or receiver that is no avatar: money comes from it or goes to it. */
export const SYSTEM_ID = '00000000-0000-0000-0000-000000000000';

const TIMEOUT_MS = 10_000;

const md5 = (text: string) => createHash('md5').update(text, 'ascii').digest('hex');

/**
 * The secretAccessCode that handleScriptTransaction expects: it hashes the key with the
 * address it sees the request come from.
 */
export function accessCode(scriptKey: string, clientAddress: string): string {
	return md5(`${md5(`${scriptKey}_${clientAddress}`)}_${SCRIPT_SALT}`);
}

/**
 * Posts an XML-RPC call whose body needs the connection's own local address, which is the
 * address the Money Server sees: the Docker network has no NAT between containers.
 */
async function call(
	server: MoneyServer,
	method: string,
	build: (localAddress: string) => XmlRpcStruct
): Promise<XmlRpcStruct> {
	const body = await new Promise<string>((resolve, reject) => {
		// A new connection each time, so that `connect` fires and gives the local address.
		const request = http.request(server.url, {
			method: 'POST',
			agent: false,
			headers: { 'content-type': 'text/xml' },
			timeout: TIMEOUT_MS
		});
		request.on('socket', (socket) => {
			socket.once('connect', () => {
				const body = methodCall(method, build(socket.localAddress ?? ''));
				request.setHeader('content-length', Buffer.byteLength(body));
				request.end(body);
			});
		});
		request.on('timeout', () => request.destroy(new Error('The Money Server did not answer')));
		request.on('error', reject);
		request.on('response', (response) => {
			const chunks: Buffer[] = [];
			response.on('data', (chunk: Buffer) => chunks.push(chunk));
			response.on('error', reject);
			response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		});
	});
	return parseMethodResponse(body);
}

/**
 * The avatar's balance, read from the Money Server's own table, or null when it has no row
 * for it: it makes one when the avatar first enters a region, and cannot move currency for
 * an avatar without one.
 */
export async function getBalance(db: Queryable, userId: string): Promise<number | null> {
	const [rows] = await db.execute<(RowDataPacket & { balance: number })[]>(
		'SELECT balance FROM balances WHERE user = :userId',
		{ userId }
	);
	return rows[0]?.balance ?? null;
}

export class MoneyServerRefusedError extends Error {}

export interface Transfer {
	senderId: string;
	receiverId: string;
	amount: number;
	type: number;
	description: string;
}

/**
 * Moves `amount` between two accounts, either of them the system. The Money Server refuses
 * to take more than the sender has, and pushes each avatar's new balance to its viewer, if
 * it is in a region. Both avatars must have entered a region once since the Money Server
 * runs: it only knows avatars that have.
 */
export async function transfer(server: MoneyServer, move: Transfer): Promise<void> {
	const result = await call(server, 'SendMoney', (localAddress) => ({
		senderID: move.senderId,
		receiverID: move.receiverId,
		amount: move.amount,
		transactionType: move.type,
		description: move.description,
		secretAccessCode: accessCode(server.scriptKey, localAddress)
	}));
	if (result.success !== true) {
		const reason = typeof result.message === 'string' ? result.message : 'no reason given';
		throw new MoneyServerRefusedError(`The Money Server refused the transfer: ${reason}`);
	}
}

/** Credits a purchase of `amount` to an avatar, from the system. */
export async function sendMoney(
	server: MoneyServer,
	purchase: { receiverId: string; amount: number; description: string }
): Promise<void> {
	await transfer(server, { senderId: SYSTEM_ID, type: BUY_MONEY, ...purchase });
}
