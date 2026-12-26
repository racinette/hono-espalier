/**
 * Generates src/database/types.gen.ts from database.config.ts using PGlite (or the compose.yaml server when
 * engine: 'postgres'). With --check it writes nothing and fails when stale.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { tsImport } from 'tsx/esm/api';
import { typesOf } from '../dist/postgres/database-types.js';
import { engineOf } from '../dist/postgres/schema.js';
import { createTestDatabase } from '../dist/testing/postgres/database.js';
import { migratedDatabase } from '../dist/testing/postgres/inProcess.js';
import { generated } from '../dist/tooling/generated.js';

const root = process.cwd();
const { default: config } = await tsImport(
  pathToFileURL(path.join(root, 'database.config.ts')).href,
  import.meta.url,
);

/** The address at DATABASE_PORT, where a machine moves the server of compose.yaml. */
function atPort(address) {
  if (!process.env.DATABASE_PORT) return address;
  const url = new URL(address);
  url.port = process.env.DATABASE_PORT;
  return String(url);
}

function adminUrlOf() {
  if (process.env.ADMIN_DATABASE_URL) return process.env.ADMIN_DATABASE_URL;
  const examplePath = path.join(root, 'envs/serve.env.example');
  if (existsSync(examplePath)) {
    const parsed = parseEnv(readFileSync(examplePath, 'utf8'));
    if (parsed.DATABASE_URL) return atPort(parsed.DATABASE_URL);
  }
  return atPort('postgres://api:api@127.0.0.1:5462/api');
}

const onServer =
  engineOf(config) === 'postgres'
    ? await createTestDatabase(config, { adminUrl: adminUrlOf(), root })
    : undefined;
const database = onServer
  ? { db: onServer.db, close: onServer.drop }
  : await migratedDatabase(config, root);
try {
  if (config.tables === undefined)
    throw new Error(
      'database.config.ts does not set `tables`, which `db:types` needs to know which tables to write types for.',
    );
  const code = await typesOf(database.db, config.tables);
  await generated('src/database/types.gen.ts', 'db:types', code, root);
} finally {
  await database.close();
}
