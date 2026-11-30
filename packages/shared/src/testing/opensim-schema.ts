import { readFile } from 'node:fs/promises';

/**
 * OpenSim 0.9.3.0's tables, dumped from a simulator's first start (`mariadb-dump --no-data`).
 * Dump it again after an OpenSim upgrade.
 */
export function readOpenSimSchema(): Promise<string> {
	return readFile(new URL('./fixtures/opensim-schema.sql', import.meta.url), 'utf8');
}

/** The DTL/NSL Money Server's tables, which it creates at its first start. */
export function readMoneySchema(): Promise<string> {
	return readFile(new URL('./fixtures/money-schema.sql', import.meta.url), 'utf8');
}
