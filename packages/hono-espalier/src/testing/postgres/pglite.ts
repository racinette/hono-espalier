/**
 * The database of the unit tests: PostgreSQL in this process (PGlite), or on the server of compose.yaml
 * when `database.config.ts` sets `engine: 'postgres'`.
 */
import { after } from 'node:test';
import { engineOf, schemaOf } from '../../postgres/schema.js';
import type { Source } from '../../postgres/schema.js';
import type { Database } from '../../postgres/types.js';
import { migrated, start } from './inProcess.js';
import { createServerRunner } from './onServer.js';

export function createUnitDatabase<Tables>(
  source: Source,
  {
    adminUrl,
    root = process.cwd(),
  }: {
    readonly adminUrl: string;
    readonly root?: string;
  },
): () => Promise<Database<Tables>> {
  let started: ReturnType<typeof start<Tables>> | undefined;
  let read: Promise<string> | undefined;
  const server = createServerRunner<Tables>(source, { adminUrl, root });

  // PostgreSQL keeps a timer of its own, which would hold the process ten seconds after the last test.
  after(async () => {
    if (started !== undefined) await (await started).pglite.close();
    await server.close();
  });

  return async () => {
    if (engineOf(source) === 'postgres') return server.empty();
    started ??= start<Tables>();
    read ??= schemaOf(source, 'pglite', root);
    const { pglite, db } = await started;
    await migrated(pglite, await read);
    return db;
  };
}
