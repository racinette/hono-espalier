#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const COMMANDS = {
  init: 'init.mjs',
  routes: 'routes.mjs',
  openapi: 'openapi.mjs',
  'openapi-breaks': 'openapi-breaks.mjs',
  'db-types': 'db-types.mjs',
  'db-reset': 'db-reset.mjs',
  'build-wire': 'build-wire.mjs',
  lint: 'lint.mjs',
  untested: 'untested.mjs',
};

const USAGE = `hono-espalier <command> [options]

  init <dir>             scaffold a new governed Hono API
  routes [--check]       generate or check src/routes.gen.ts
  openapi [--check]      generate or check openapi.json
  openapi-breaks <rev>   list breaking OpenAPI changes since <rev>
  db-types [--check]     generate or check src/database/types.gen.ts
  db-reset               recreate the local development database from database.config.ts
  build-wire             build client wire schemas into dist/wire/
  lint [--base | --unlock]
                         run espalier lint with config and framework-version lock checks
  untested               list src/ modules without unit tests
`;

const [command, ...rest] = process.argv.slice(2);
if (command === undefined || command === '--help' || command === '-h') {
  process.stdout.write(USAGE);
  process.exit(0);
}

const file = COMMANDS[command];
if (file === undefined) {
  process.stderr.write(`Unknown command: ${command}\n\n${USAGE}`);
  process.exit(2);
}

process.argv = [process.argv[0], join(HERE, file), ...rest];
await import(pathToFileURL(join(HERE, file)).href);
