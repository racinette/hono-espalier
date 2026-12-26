/**
 * The database of the unit tests where `database.config.ts` has them on the server of compose.yaml,
 * `engine: 'postgres'`, as its schema is more than PostgreSQL in their own process runs.
 */
import { randomBytes } from 'node:crypto';
import { connect } from '../../postgres/connect.js';
import { schemaOf } from '../../postgres/schema.js';
import type { Source } from '../../postgres/schema.js';
import type { Database } from '../../postgres/types.js';
import { logger } from '../../programs/log.js';
import { asAdmin } from './database.js';

export type ServerRunner<Tables> = {
  /** The name of this run's database. */
  readonly run: string;
  /** The database with the schema and no row: another copy for each that asks, and the one before is gone. */
  readonly empty: () => Promise<Database<Tables>>;
  /** Takes both databases away, where there are any. */
  readonly close: () => Promise<void>;
};

export function createServerRunner<Tables>(
  source: Source,
  {
    adminUrl,
    root = process.cwd(),
  }: {
    readonly adminUrl: string;
    readonly root?: string;
  },
): ServerRunner<Tables> {
  const run = `unit_${randomBytes(6).toString('hex')}`;
  const withSchema = `${run}_schema`;
  const urlOf = (name: string): string => {
    const there = new URL(adminUrl);
    there.pathname = `/${name}`;
    return String(there);
  };
  let made: Promise<void> | undefined;
  let open: Database<Tables> | undefined;

  return {
    run,
    empty: async () => {
      made ??= (async () => {
        try {
          await asAdmin(adminUrl, `CREATE DATABASE ${withSchema}`);
        } catch (error) {
          throw new Error(
            'database.config.ts has the unit tests on the server of compose.yaml, which does not answer: npm run db:up starts it.',
            { cause: error },
          );
        }
        await asAdmin(
          urlOf(withSchema),
          await schemaOf(source, 'postgres', root),
        );
      })();
      await made;
      await open?.destroy();
      await asAdmin(adminUrl, `DROP DATABASE IF EXISTS ${run} WITH (FORCE)`);
      await asAdmin(adminUrl, `CREATE DATABASE ${run} TEMPLATE ${withSchema}`);
      open = connect<Tables>(urlOf(run), { log: logger('silent') });
      return open;
    },
    close: async () => {
      if (made === undefined) return;
      await made.catch(() => undefined);
      await open?.destroy();
      for (const name of [run, withSchema])
        await asAdmin(adminUrl, `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      made = undefined;
      open = undefined;
    },
  };
}
