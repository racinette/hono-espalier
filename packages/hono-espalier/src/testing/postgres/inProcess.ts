/**
 * PostgreSQL in this process, as PGlite has it: what the unit tests ask, and what `db:types` reads.
 * It declares no test, so a script may have it.
 */
import { PGlite } from '@electric-sql/pglite';
import { CompiledQuery, Kysely, PGliteDialect } from 'kysely';
import type { Dialect, DialectAdapter, Driver } from 'kysely';
import type { Database } from '../../postgres/types.js';
import { schemaOf } from '../../postgres/schema.js';
import type { Source } from '../../postgres/schema.js';

const INT8 = 20;

/**
 * The driver, which refuses a connection while a transaction has the one there is: who asks then is no part
 * of the transaction, and would wait for its end, which waits for them.
 */
function alone(driver: Driver): Driver {
  let open = false;
  const own: Partial<Driver> = {
    acquireConnection: (...given) => {
      if (open)
        throw new Error(
          'The database was asked by `db` while a transaction is open: ask by the transaction itself, `tx`, as what `db` reads sees nothing the transaction wrote.',
        );
      return driver.acquireConnection(...given);
    },
    beginTransaction: async (connection, settings) => {
      await driver.beginTransaction(connection, settings);
      open = true;
      const modes = [
        settings.isolationLevel && `ISOLATION LEVEL ${settings.isolationLevel}`,
        settings.accessMode,
      ].filter((mode) => mode !== undefined);
      if (modes.length > 0)
        await connection.executeQuery(
          CompiledQuery.raw(`SET TRANSACTION ${modes.join(', ')}`),
        );
    },
    commitTransaction: async (...given) => {
      open = false;
      await driver.commitTransaction(...given);
    },
    rollbackTransaction: async (...given) => {
      open = false;
      await driver.rollbackTransaction(...given);
    },
  };
  return new Proxy(driver, {
    get: (target, name) => {
      if (name in own) return Reflect.get(own, name) as unknown;
      const value = Reflect.get(target, name) as unknown;
      return typeof value === 'function'
        ? (value.bind(target) as unknown)
        : value;
    },
  });
}

/** PGlite as Kysely asks it, one asker at a time. */
function dialectOf(pglite: PGlite): Dialect {
  const dialect = new PGliteDialect({ pglite });
  return {
    createAdapter: () =>
      Object.create(dialect.createAdapter(), {
        supportsMultipleConnections: { value: true },
      }) as DialectAdapter,
    createDriver: () => alone(dialect.createDriver()),
    createIntrospector: (db) => dialect.createIntrospector(db),
    createQueryCompiler: () => dialect.createQueryCompiler(),
  };
}

/** A database with nothing in it. */
export async function start<Tables>(): Promise<{
  readonly pglite: PGlite;
  readonly db: Database<Tables>;
}> {
  const pglite = await PGlite.create({ parsers: { [INT8]: BigInt } });
  return {
    pglite,
    db: new Kysely<Tables>({ dialect: dialectOf(pglite) }),
  };
}

/** Takes out all there is, and gives the database the schema anew. */
export async function migrated(pglite: PGlite, sql: string): Promise<void> {
  await pglite.exec(`
    DO $$ DECLARE name text; BEGIN
      FOR name IN SELECT nspname FROM pg_namespace
        WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema'
      LOOP EXECUTE format('DROP SCHEMA %I CASCADE', name); END LOOP;
    END $$;
    CREATE SCHEMA public;
    ${sql}`);
}

/**
 * A database of its own with every migration run, for what is no test and reads what the migrations make:
 * `db:types`. Whoever asks for it closes it.
 */
export async function migratedDatabase<Tables>(
  source: Source,
  root = process.cwd(),
): Promise<{
  readonly db: Database<Tables>;
  readonly close: () => Promise<void>;
}> {
  const { pglite, db } = await start<Tables>();
  await migrated(pglite, await schemaOf(source, 'pglite', root));
  return { db, close: () => pglite.close() };
}
