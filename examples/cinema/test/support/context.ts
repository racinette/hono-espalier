import {
  arrived,
  asked,
  captureLog,
  decoded,
  withClients,
} from 'hono-espalier/testing';
import type { LogLine } from 'hono-espalier/testing';
import type { Database } from '../../src/database/types.js';
import type { Context, Dependencies } from '../../src/types.js';
import { emptyDatabase } from './pglite.js';

export { arrived, asked, decoded };

export type Given<Added extends object = object> = {
  readonly context: Context & Added;
  readonly dependencies: Dependencies;
  readonly db: Database;
  readonly logged: readonly LogLine[];
};

type Own = {
  readonly [Name in keyof Context]?: Partial<Context[Name]>;
};

export async function context<Added extends object = object>(
  own: Own & Added = {} as Added,
): Promise<Given<Added>> {
  const db = await emptyDatabase();
  const { log, logged } = captureLog();
  const given = withClients({ db, log, ...own }) as unknown as Context & Added;
  const dependencies = {
    log,
    ...own,
    db,
    mostBodyBytes: 100_000,
    proxies: 0,
    origins: '*',
  } as unknown as Dependencies;
  return { context: given, dependencies, db, logged };
}
