/**
 * A database of its own for a test, on a PostgreSQL server: with the schema `database.config.ts` says,
 * all of it, and dropped afterwards.
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { connect } from '../../postgres/connect.js';
import { schemaOf } from '../../postgres/schema.js';
import type { Source } from '../../postgres/schema.js';
import type { Database } from '../../postgres/types.js';
import { logger } from '../../programs/log.js';

export type TestDatabase<Tables> = {
  readonly url: string;
  readonly db: Database<Tables>;
  /** Runs SQL on a connection of its own. */
  readonly admin: (text: string) => Promise<pg.QueryResult>;
  readonly drop: () => Promise<void>;
};

export async function asAdmin(
  url: string,
  text: string,
): Promise<pg.QueryResult> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await client.query(text);
  } finally {
    await client.end();
  }
}

/** With the schema as `source` has it; or with nothing, for a test of what makes it. */
export async function createTestDatabase<Tables>(
  source: Source,
  {
    adminUrl,
    empty = false,
    root = process.cwd(),
  }: {
    readonly adminUrl: string;
    readonly empty?: boolean;
    readonly root?: string;
  },
): Promise<TestDatabase<Tables>> {
  const name = `test_${randomBytes(6).toString('hex')}`;
  await asAdmin(adminUrl, `CREATE DATABASE ${name}`);
  const there = new URL(adminUrl);
  there.pathname = `/${name}`;
  const url = there.toString();
  const db = connect<Tables>(url, { log: logger('silent') });
  const drop = async () => {
    await db.destroy();
    await asAdmin(adminUrl, `DROP DATABASE ${name} WITH (FORCE)`);
  };
  try {
    if (!empty) await asAdmin(url, await schemaOf(source, 'postgres', root));
  } catch (error) {
    await drop();
    throw error;
  }
  return {
    url,
    db,
    admin: (text) => asAdmin(url, text),
    drop,
  };
}
