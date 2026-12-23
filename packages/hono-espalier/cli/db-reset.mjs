/**
 * Recreates the local development database from database.config.ts.
 * Refuses any database host that is not local.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { tsImport } from 'tsx/esm/api';
import { schemaOf } from '../dist/postgres/schema.js';

const root = process.cwd();
const { default: source } = await tsImport(
  pathToFileURL(path.join(root, 'database.config.ts')).href,
  import.meta.url,
);

const url = process.env.DATABASE_URL ?? '';
const named = URL.canParse(url) ? new URL(url) : undefined;
const host = named?.hostname ?? '';
if (
  named === undefined ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(host)
) {
  process.stderr.write(
    `DATABASE_URL names ${host === '' ? 'no database' : host}: db:reset is for a database of this machine, as envs/serve.env names it.\n`,
  );
  process.exit(1);
}

const on = (database) => {
  const there = new URL(named);
  there.pathname = `/${encodeURIComponent(database)}`;
  return new pg.Client({ connectionString: String(there) });
};

const asked = async (client, ...texts) => {
  await client.connect();
  try {
    for (const text of texts) await client.query(text);
  } finally {
    await client.end();
  }
};

const ident = (name) => `"${name.replaceAll('"', '""')}"`;

const name = decodeURIComponent(named.pathname.slice(1));
const anew = `${name}_anew`;
const server = () => on('postgres');
await asked(
  server(),
  `DROP DATABASE IF EXISTS ${ident(anew)} WITH (FORCE)`,
  `CREATE DATABASE ${ident(anew)}`,
);
try {
  await asked(on(anew), await schemaOf(source, 'postgres', root));
} catch (error) {
  await asked(server(), `DROP DATABASE ${ident(anew)} WITH (FORCE)`);
  throw error;
}
await asked(
  server(),
  `DROP DATABASE IF EXISTS ${ident(name)} WITH (FORCE)`,
  `ALTER DATABASE ${ident(anew)} RENAME TO ${ident(name)}`,
);
process.stdout.write(
  `The database ${name} of ${host} has the schema, and no row.\n`,
);
