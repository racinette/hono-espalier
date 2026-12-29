/**
 * examples/cinema (which extends hono-espalier/espalier/postgres-migrations via Espalier virtual tree),
 * in a copy where each rule is broken once: each is found where it was broken, and nothing else is.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import {
  appendFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { check } from 'espalier';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const cinemaRoot = path.resolve(pkgRoot, '../../examples/cinema');

const run = (...command) =>
  execFileSync(command[0], command.slice(1), { cwd: copy, stdio: 'pipe' });
const write = async (file, text) => {
  await mkdir(path.dirname(path.join(copy, file)), { recursive: true });
  await writeFile(path.join(copy, file), text);
};
let copy;
let workspace;

const EXAMPLE = 'src/routes/api/rules-example';
const ENDPOINTS = [
  `${EXAMPLE}/GET`,
  `${EXAMPLE}/[thing]/PATCH`,
  `${EXAMPLE}/[thing]/DELETE`,
];
const testOf = (endpoint) =>
  `test/unit/${endpoint.slice('src/'.length)}/route.test.ts`;
const SHARED = ['functions', 'queries', 'schemas'].map(
  (kind) => `src/shared/${kind}/rulesExample.ts`,
);
const SQL = 'src/shared/sql/rulesExample.ts';
const CLIENT = 'src/clients/rules-example';
const numbered = (number) => String(number).padStart(5, '0');
const migrations = (await readdir(path.join(cinemaRoot, 'migrations'))).filter(
  (name) => name.endsWith('.sql'),
);
const MIGRATION = `migrations/${numbered(migrations.length + 1)}_rules_example.sql`;

const declaration = (endpoint) =>
  `espalier/${endpoint.replace(/\[\w+\]/g, "'$&'")}/ESPALIER.mjs`;
const declared = "export const instanceOf = '[segment]+';\n";

before(async () => {
  // The image is built from the root of the workspace, so the copy is where the example is in one.
  workspace = await mkdtemp(path.join(tmpdir(), 'rules-'));
  copy = path.join(workspace, 'examples/cinema');
  await mkdir(copy, { recursive: true });
  const repository = path.resolve(pkgRoot, '../..');
  for (const file of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'])
    await cp(path.join(repository, file), path.join(workspace, file));
  await mkdir(path.join(workspace, 'packages'));
  await symlink(pkgRoot, path.join(workspace, 'packages/hono-espalier'));
  for (const each of await readdir(cinemaRoot))
    if (!['.git', 'node_modules', 'dist', 'var'].includes(each))
      await cp(path.join(cinemaRoot, each), path.join(copy, each), {
        recursive: true,
      });
  await symlink(path.join(cinemaRoot, 'node_modules'), path.join(copy, 'node_modules'));
  for (const endpoint of ENDPOINTS)
    await write(declaration(endpoint), declared);
  for (const endpoint of ENDPOINTS) {
    run(
      'node_modules/.bin/espalier',
      'create',
      `${endpoint}/`,
      '--with',
      'queries.ts',
    );
    for (const shared of SHARED)
      await appendFile(
        path.join(copy, endpoint, 'route.ts'),
        `import '#${shared}';\n`,
      );
    run('node_modules/.bin/espalier', 'create', testOf(endpoint));
  }
  await write(
    `${ENDPOINTS[1]}/types.ts`,
    "import type { bodySchema } from './schema.js';\nexport type Body = typeof bodySchema;\n",
  );
  await appendFile(
    path.join(copy, ENDPOINTS[1], 'queries.ts'),
    "import type { Body } from './types.js';\n",
  );
  run('node_modules/.bin/espalier', 'create', `${CLIENT}/`);
  for (const shared of [...SHARED, SQL])
    await write(shared, 'export const rulesExample = 1;\n');
  await write(
    MIGRATION,
    '-- +goose Up\nSELECT 1;\n\n-- +goose Down\nSELECT 1;\n',
  );
  // The example has no public endpoint, so what is released here has one.
  const api = JSON.parse(await readFile(path.join(copy, 'openapi.json'), 'utf8'));
  api.paths['/api/v1/alive'] = api.paths['/api/alive'];
  await write('openapi.json', `${JSON.stringify(api, null, 2)}\n`);
  for (const name of Object.keys(process.env))
    if (name.startsWith('GIT_')) Reflect.deleteProperty(process.env, name);
  const user = ['-c', 'user.name=rules', '-c', 'user.email=rules@localhost'];
  run('git', 'init');
  run('git', 'add', '--all', '--', ':!node_modules');
  run('git', ...user, 'commit', '--no-gpg-sign', '--message', 'The project');
  // What is committed is released, by the tags that lint.released of the example names.
  run('git', 'tag', 'cinema@1.0.0');
});
after(() => rm(workspace, { recursive: true, force: true }));

const found = async () =>
  (await check({ cwd: copy, base: 'HEAD' }))
    .map((issue) => `${issue.code} ${issue.path}`)
    .sort();

const adding = (line) => (text) => `${text ?? ''}\n${line}\n`;
const importing = (from) => adding(`import '${from}';`);
const putting = (to, from) => (text) => {
  assert.ok(text.includes(from), `There is no ${from} to replace.`);
  return text.replace(from, to);
};
const gone = () => undefined;
const same = (text) => text;
const TEST =
  "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('is one', () => { assert.ok(1); });\n";

const PRODUCTION_PORT = JSON.parse(
  readFileSync(path.join(cinemaRoot, 'configs/production.json'), 'utf8'),
).http.port;
const OTHER_PORT = PRODUCTION_PORT === 80 ? 81 : 80;

const [LIST, CHANGE, REMOVE] = ENDPOINTS;
const [FUNCTION, QUERY, SCHEMA] = SHARED;
const route = () => 'export const route = GET({});';

const BROKEN = [
  ['unexpected_path', `${LIST}/cache.ts`, adding('')],
  ['one-export', `${LIST}/route.ts`, adding('export const a = 1;')],
  ['import', `${LIST}/queries.ts`, importing('hono')],
  ['throw', `${LIST}/queries.ts`, adding('throw new Error();')],
  ['coerce', `${LIST}/schema.ts`, adding('const limit = z.coerce.number();')],
  ['object-kind', `${LIST}/schema.ts`, adding('const e = itemSchema.strip();')],
  ['one-way', `${LIST}/schema.ts`, adding('const g = z.string().transform(isOne);')],
  ['schema-form', `${LIST}/schema.ts`, putting('', ' satisfies JsonSchema')],
  ['endpoint', `${CHANGE}/route.ts`, putting('made({', 'PATCH({')],
  ['own-schema', `${LIST}/route.ts`, putting('query: answerSchema,\n  answers:', 'answers:')],
  ['import', `${CHANGE}/route.ts`, importing(`#${LIST}/queries.ts`)],
  ['import', `${CHANGE}/schema.ts`, importing('kysely')],
  ['params-name', `${CHANGE}/schema.ts`, putting('other:', 'thing:')],
  ['strict', `${CHANGE}/schema.ts`, putting('.object(', '.strictObject(')],
  ['endpoint-type', `${CHANGE}/types.ts`, adding('export type Change = Body;')],
  ['type-use', `${CHANGE}/types.ts`, adding('')],
  ['missing_required_file', `${REMOVE}/schema.ts`, gone],
  ['undeclared_instance', `${EXAMPLE}/PUT/route.ts`, route, `${EXAMPLE}/PUT/`],
  [undefined, `${EXAMPLE}/PUT/schema.ts`, adding('')],
  [undefined, `${EXAMPLE}/PUT/queries.ts`, adding('')],
  ['one-export', FUNCTION, adding('export const a = 1;')],
  ['import', FUNCTION, importing('#src/app.js')],
  ['import', QUERY, importing('hono')],
  ['import', SCHEMA, importing('node:zlib')],
  ['import', SQL, importing('hono-espalier/http')],
  ['import', 'src/methods.ts', importing('#src/app.js')],
  ['import', `${CLIENT}/client.ts`, importing('#src/app.js')],
  ['timeout', `${CLIENT}/client.ts`, putting('', ', { signal }')],
  ['one-export', `${CLIENT}/client.ts`, adding('export const a = 1;')],
  ['import', `${CLIENT}/schema.ts`, importing('pg')],
  ['shared-use', 'src/shared/functions/unused.ts', adding('export const unused = 1;')],
  ['import', 'src/database/domains.ts', importing('hono-espalier/http')],
  ['import', 'src/app.ts', importing('hono-espalier/postgres')],
  ['program', 'src/bin/serve.ts', adding('export const a = 1;')],
  ['in-transaction', `${LIST}/route.ts`, adding('const all = ({ db }) => db.transaction().execute(() => TODO(db));')],
  ['connection', FUNCTION, adding("fetch('/');")],
  ['environment', 'src/bin/serve.ts', adding('process.env.URL;')],
  ['sql', QUERY, adding("import { sql } from 'kysely';")],
  ['name', 'src/shared/sql/helpers.ts', adding('export const helpers = 1;')],
  ['migration-number', 'migrations/99999_late.sql', () => '-- +goose Up\nSELECT 1;\n\n-- +goose Down\nSELECT 1;\n'],
  ['migration-ways', MIGRATION, putting('SELECT 1;\n', '-- +goose Down\nSELECT 1;\n')],
  ['migration-released', MIGRATION, adding('SELECT 1;')],
  ['api-breaks', 'openapi.json', putting('"/api/live": {', '"/api/v1/alive": {')],
  ['file_changed', 'tsconfig.json', adding('')],
  ['image-base', 'docker/Dockerfile', putting(':24-alpine', ':24.23.0-alpine')],
  ['image-user', 'docker/Dockerfile', putting('USER root', 'USER node')],
  ['image-port', 'docker/Dockerfile', putting(`EXPOSE ${OTHER_PORT}`, `EXPOSE ${PRODUCTION_PORT}`)],
  ['image-copy', 'docker/Dockerfile', putting('COPY src ', 'COPY examples/cinema/src ')],
  ['image-context', 'docker/Dockerfile.dockerignore', putting('', '*\n')],
  ['untested-endpoint', `${EXAMPLE}/PUT/route.ts`, same],
  ['endpoint-title', testOf(LIST), putting("describe('the list'", "describe('GET /api/rules-example'")],
  ['mirror', 'test/unit/orders.test.ts', () => TEST],
  ['no-test', 'test/integration/nothing.test.ts', adding('')],
  ['support-asserts', 'test/support/context.ts', importing('node:assert/strict')],
  ['exact-version', 'package.json', putting('"espalier": "^', '"espalier": "')],
  ['env', 'envs/serve.env.example', adding('HTTP_PORT=8797')],
  ['config', 'configs/test.json', putting('"port": "0"', '"port": 0')],
  ['unexpected_path', 'src/notes.md', adding('')],
];

test('examples/cinema breaks no rule through the virtual tree, with endpoints as they are created', async () => {
  assert.deepEqual(await found(), []);
});

test('each rule, broken once, is found where it was broken', async () => {
  for (const [, file, broken] of BROKEN) {
    const there = path.join(copy, file);
    const text = existsSync(there) ? await readFile(there, 'utf8') : undefined;
    const other = broken(text);
    if (other === undefined) await rm(there);
    else await write(file, other);
  }
  const expected = BROKEN.flatMap(([code, file, , found = file]) =>
    code ? `${code} ${found}` : [],
  );
  assert.deepEqual(await found(), expected.sort());
});
