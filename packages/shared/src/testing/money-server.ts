import { createHash, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type mysql from 'mysql2/promise';
import {
	methodResponse,
	parseMethodCall,
	type XmlRpcStruct,
	type XmlRpcValue
} from '../server/xmlrpc.ts';

const SYSTEM_ID = '00000000-0000-0000-0000-000000000000';

const md5 = (text: string) => createHash('md5').update(text).digest('hex');

/** handleScriptTransaction's check, written again here so that it also tests the sites' own. */
const accessCode = (key: string, address: string) => md5(`${md5(`${key}_${address}`)}_opensim-web`);

const text = (value: XmlRpcValue | undefined) => (typeof value === 'string' ? value : '');

/**
 * A pretend Money Server for the sites' tests. It answers SendMoney as the real one does, on
 * the test database, through a connection that can write its tables (root): it checks
 * the access code against the address it sees, refuses to take more than the sender has,
 * and writes balances and transactions.
 */
/** `port` 0 takes a free one, read from the server's address. */
export function startMoneyServer(db: mysql.Pool, port: number, scriptKey: string): Promise<Server> {
	async function sendMoney(params: XmlRpcStruct, address: string): Promise<XmlRpcStruct> {
		if (params.secretAccessCode !== accessCode(scriptKey, address)) {
			return { success: false, message: 'not match Script Key' };
		}
		const sender = text(params.senderID) || SYSTEM_ID;
		const receiver = text(params.receiverID);
		const amount = Number(params.amount);
		const connection = await db.getConnection();
		try {
			await connection.beginTransaction();
			if (sender !== SYSTEM_ID) {
				const [rows] = await connection.query<mysql.RowDataPacket[]>(
					'SELECT balance FROM balances WHERE user = ? FOR UPDATE',
					[sender]
				);
				if (!rows[0] || rows[0].balance < amount) {
					await connection.rollback();
					return { success: false };
				}
				await connection.query('UPDATE balances SET balance = balance - ? WHERE user = ?', [
					amount,
					sender
				]);
			}
			if (receiver !== SYSTEM_ID) {
				await connection.query('UPDATE balances SET balance = balance + ? WHERE user = ?', [
					amount,
					receiver
				]);
			}
			await connection.query(
				`INSERT INTO transactions (UUID, sender, receiver, amount, regionHandle, regionUUID, type,
				   time, secure, status, commonName, description)
				 VALUES (?, ?, ?, ?, '0', '', ?, UNIX_TIMESTAMP(), '', 0, '', ?)`,
				[
					randomUUID(),
					sender,
					receiver,
					amount,
					Number(params.transactionType),
					text(params.description)
				]
			);
			await connection.commit();
			return { success: true };
		} catch (error) {
			await connection.rollback();
			throw error;
		} finally {
			connection.release();
		}
	}

	const server = createServer((request, response) => {
		let body = '';
		request.on('data', (chunk: Buffer) => (body += chunk.toString()));
		request.on('end', () => {
			const call = parseMethodCall(body);
			const answer =
				call.method === 'SendMoney'
					? sendMoney(call.params, request.socket.remoteAddress ?? '')
					: Promise.resolve({ success: false, message: `No method ${call.method}` });
			answer.then(
				(result) => {
					response.setHeader('content-type', 'text/xml');
					response.end(methodResponse(result));
				},
				(error: unknown) => {
					console.error('[money-server]', error);
					response.statusCode = 500;
					response.end();
				}
			);
		});
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
