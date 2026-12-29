/** The files around src/: migrations, commands, compose, Dockerfile, configs, envs, workflows, middlewares. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import * as example from '../../espalier/base/rules/envs/[program@kebab].env.example.mjs';
import * as config from '../../espalier/base/rules/configs/[environment@kebab].json.mjs';
import * as commands from '../../espalier/base/rules/package.json.mjs';
import * as compose from '../../espalier/postgres-base/rules/compose.yaml.mjs';
import * as image from '../../espalier/base/rules/docker/Dockerfile.mjs';
import * as context from '../../espalier/base/rules/docker/Dockerfile.dockerignore.mjs';
import * as node from '../../espalier/base/rules/.nvmrc.mjs';
import * as workflow from '../../espalier/base/rules/.github/workflows/verify.yml.mjs';
import * as commit from '../../espalier/base/rules/.githooks/pre-commit.mjs';
import * as build from '../../espalier/base/rules/tsconfig.build.json.mjs';
import * as baseUpdates from '../../espalier/base/rules/.github/dependabot.yml.mjs';
import * as pgUpdates from '../../espalier/postgres-base/rules/.github/dependabot.yml.mjs';
import * as throughBase from '../../espalier/base/rules/src/middlewares/[middleware@camel].ts.mjs';
import * as throughPg from '../../espalier/postgres-base/rules/src/middlewares/[middleware@camel].ts.mjs';
import * as tested from '../../espalier/base/rules/[...path]/tested.mjs';
import * as together from '../../espalier/postgres-base/rules/test/integration/[subject@kebab].test.ts.mjs';
import * as migration from '../../espalier/postgres-migrations/rules/migrations/[number=00000]_[subject@snake].sql.mjs';
import { runRule } from 'espalier';
import * as described from '../../espalier/base/rules/openapi.json.mjs';
import { saidOf, saidOfAll, saidOfGroup, says } from './rules.mjs';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const cinemaRoot = path.resolve(pkgRoot, '../../examples/cinema');

test('the migrations are numbered from 00001, with none left out and none twice', async () => {
  const numbered = (...numbers) =>
    saidOfGroup(
      migration,
      'order',
      numbers.map((number, place) => ({
        path: `migrations/${number}_step_${place}.sql`,
        captures: { number },
      })),
    );
  assert.deepEqual(await numbered('00001', '00002', '00003'), []);
  says(
    await numbered('00001', '00003'),
    /00003_step_1\.sql: This is the migration after 1 others: its number is 00002\.$/,
  );
  says(await numbered('00001', '00001'), /its number is 00002\.$/);
  says(await numbered('00002'), /its number is 00001\.$/);
});

test('a migration that is released does not change, and a new one may come', () => {
  const said = (change) => {
    const codes = [];
    migration.beforeRelease({ change, emit: ({ code }) => codes.push(code) });
    return codes;
  };
  assert.deepEqual(said('added'), []);
  assert.deepEqual(said('modified'), ['migration-released']);
  assert.deepEqual(said('deleted'), ['migration-released']);
});

/** What is said of an API that was released with some paths, and has others now; undefined for no file. */
async function saidOfApi(then, now) {
  const tree = (paths) =>
    paths === undefined
      ? {}
      : { 'openapi.json': JSON.stringify({ openapi: '3.1.0', paths }) };
  const issues = await runRule(described, {
    path: 'openapi.json',
    tree: tree(now),
    released: { tree: tree(then) },
  });
  return issues.map(({ code, key }) => (key ? `${code} ${key}` : code));
}
const answering = (...fields) => ({
  get: {
    responses: {
      200: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: Object.fromEntries(
                fields.map((name) => [name, { type: 'string' }]),
              ),
              required: fields,
            },
          },
        },
      },
    },
  },
});

test('a public endpoint, whose path has a version, grows and breaks nothing once released', async () => {
  const one = { '/api/v1/films': answering('name', 'year') };
  assert.deepEqual(await saidOfApi(undefined, one), []);
  assert.deepEqual(await saidOfApi(one, one), []);
  assert.deepEqual(
    await saidOfApi(one, {
      '/api/v1/films': answering('name', 'year', 'length'),
      '/api/v1/rooms': answering('name'),
    }),
    [],
  );
  assert.deepEqual(
    await saidOfApi(one, { '/api/v1/films': answering('name') }),
    ['api-breaks GET /api/v1/films, 200.year: is not there any more'],
  );
  const gone = ['api-breaks GET /api/v1/films: is not there any more'];
  assert.deepEqual(await saidOfApi(one, {}), gone);
  // Out of its version, or into another, it is not where its callers ask.
  for (const moved of ['/api/films', '/api/v2/films'])
    assert.deepEqual(
      await saidOfApi(one, { [moved]: one['/api/v1/films'] }),
      gone,
    );
  assert.deepEqual(
    await saidOfApi(one, { ...one, '/api/v2/films': answering('title') }),
    [],
  );
});

test('a private endpoint, whose path has no version, changes freely', async () => {
  // A version is a segment of its own, and a parameter is none.
  for (const path of [
    '/api/films',
    '/api/v1films',
    '/api/vip/films',
    '/api/{v1}/films',
  ]) {
    const one = { [path]: answering('name') };
    assert.deepEqual(await saidOfApi(one, { [path]: answering('title') }), []);
    assert.deepEqual(await saidOfApi(one, {}), []);
    assert.deepEqual(
      await saidOfApi(one, { '/api/v1/other': answering('name') }),
      [],
    );
  }
});

test('the version of info says nothing of what may change', async () => {
  const said = (version) =>
    runRule(described, {
      path: 'openapi.json',
      tree: { 'openapi.json': JSON.stringify({ info: { version }, paths: {} }) },
      released: {
        tree: {
          'openapi.json': JSON.stringify({
            info: { version },
            paths: { '/api/v1/films': answering('name') },
          }),
        },
      },
    });
  for (const version of ['0.1.0', '1.0.0'])
    assert.equal((await said(version)).length, 1);
});

test('openapi.json may go unless what is released has a public endpoint', async () => {
  const [open, own] = [
    { '/api/v1/films': answering('name') },
    { '/api/films': answering('name') },
  ];
  assert.deepEqual(await saidOfApi({ ...open, ...own }, undefined), [
    'api-gone',
  ]);
  assert.deepEqual(await saidOfApi(own, undefined), []);
});

test('verify runs every check and test, what needs no service through check, and every version is exact', async () => {
  const own = await readFile(path.join(cinemaRoot, 'package.json'), 'utf8');
  const said = (change) => {
    const changed = JSON.parse(own);
    change(changed);
    return saidOf(commands, 'package.json', JSON.stringify(changed));
  };
  const without = (script, name) =>
    script
      .split(' && ')
      .filter((each) => each !== `pnpm run ${name}`)
      .join(' && ');
  assert.deepEqual(await said(() => {}), []);
  for (const name of [
    'lint',
    'lint:code',
    'typecheck',
    'routes:check',
    'openapi:check',
    'db:types:check',
    'guidance:check',
    'fmt:check',
    'test',
  ]) {
    says(
      await said(({ scripts }) => {
        scripts.check = without(scripts.check, name);
      }),
      new RegExp(`^verify does not run ${name}\\.$`),
    );
    says(
      await said(({ scripts }) => {
        scripts.check = without(scripts.check, name);
        scripts.verify += ` && pnpm run ${name}`;
      }),
      new RegExp(
        `^check does not run ${name}, so a commit that breaks it goes`,
      ),
    );
  }
  says(
    await said(({ scripts }) => {
      scripts.verify = without(scripts.verify, 'test:integration');
    }),
    /^verify does not run test:integration\.$/,
  );
  says(
    await said(({ dependencies }) => {
      dependencies.zod = '^4.0.0';
    }),
    /^The version of zod is exact/,
  );
  says(
    await said(({ scripts }) => {
      scripts['routes:check'] = 'hono-espalier routes';
    }),
    /^routes:check is what routes runs, with --check.*"hono-espalier routes --check"\.$/,
  );
  says(
    await said(({ scripts }) => {
      scripts.lint = 'espalier lint';
    }),
    /^lint is hono-espalier lint, which finds/,
  );
  assert.deepEqual(
    await said((pkg) => {
      pkg.imports = {
        '#src/*': { source: './src/*', default: './dist/*' },
      };
    }),
    [],
  );
  for (const imports of [{ '#src/*': './src/*' }, undefined])
    says(
      await said((pkg) => {
        pkg.imports = imports;
      }),
      /^What is built imports by #src\/ what is built/,
    );
});

test('the database is the PostgreSQL the unit tests run on, by the version of PGlite', async () => {
  const said = (dbImage, pglite, parser, engine) =>
    saidOf(
      compose,
      'compose.yaml',
      `services:\n  cache:\n    image: redis:8.12.1-alpine\n  db:\n    image: ${dbImage}\n    ports: []\n`,
      {
        'package.json': JSON.stringify({
          devDependencies: {
            '@electric-sql/pglite': pglite,
            ...(parser && { 'pgsql-parser': parser }),
          },
        }),
        ...(engine && {
          'database.config.ts': `export default {\n  migrations: [],\n  engine: '${engine}',\n};\n`,
        }),
      },
    );
  assert.deepEqual(await said('postgres:18.7-alpine', '0.5.17', '18.4.9'), []);
  says(
    await said('postgres:18.7-alpine', '0.5.17', '17.6.2'),
    /^This is PostgreSQL 18, and pgsql-parser 17\.6\.2/,
  );
  says(
    await said('postgres:18.6-alpine', '0.5.17'),
    /^This is PostgreSQL 18\.6, and the unit tests run on 18\.7/,
  );
  assert.deepEqual(
    await said('postgres:18-alpine', '0.5.17', '18.4.9', 'postgres'),
    [],
  );
  // Verify POSTGRES_OF matches the installed @electric-sql/pglite server_version.
  const { devDependencies } = JSON.parse(
    await readFile(path.join(pkgRoot, 'package.json'), 'utf8'),
  );
  const installed = devDependencies['@electric-sql/pglite'];
  const { PGlite } = await import('@electric-sql/pglite');
  const pglite = await PGlite.create();
  const { rows } = await pglite.query('SHOW server_version');
  await pglite.close();
  assert.equal(compose.POSTGRES_OF[installed], rows[0].server_version);
});

test('the image is of one Node, runs what is built as another user than root, and is sent nothing else', async () => {
  const own = await readFile(path.join(cinemaRoot, 'docker/Dockerfile'), 'utf8');
  const {
    http: { port },
  } = JSON.parse(
    await readFile(path.join(cinemaRoot, 'configs/production.json'), 'utf8'),
  );
  const said = (text, others = {}) =>
    saidOf(image, 'docker/Dockerfile', text, {
      'configs/production.json': JSON.stringify({ http: { port } }),
      '.nvmrc': '24.23.0\n',
      'package.json': JSON.stringify({ engines: { node: '>=24.11.1' } }),
      ...others,
    });
  assert.deepEqual(await said(own), []);
  says(
    await said(own.replace(':24.23.0-alpine', ':24-alpine')),
    /^Each stage is made FROM Node of an exact version/,
  );
  says(
    await said(own.replace('USER node', 'USER root')),
    /^It runs as the user node/,
  );
  says(
    await said(own, { '.nvmrc': '24.22.0\n' }),
    /^It is Node 24\.23\.0, and \.nvmrc says 24\.22\.0/,
  );
  const sent = (text) =>
    saidOf(context, 'docker/Dockerfile.dockerignore', text);
  assert.deepEqual(await sent('# All of it.\n\n*\n!src\n'), []);
  says(await sent('node_modules\n.git\n'), /^It leaves everything out first/);
});

test('the image copies what is in the folder it is built from, and what is sent of that', async (t) => {
  const workspace = await mkdtemp(path.join(tmpdir(), 'image-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const root = path.join(workspace, 'api');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'package.json'), '{}');
  await writeFile(path.join(workspace, 'pnpm-lock.yaml'), '');
  const own = await readFile(path.join(cinemaRoot, 'docker/Dockerfile'), 'utf8');
  const said = async (copies, folder, ignore) => {
    const issues = await saidOf(
      image,
      'docker/Dockerfile',
      own.replace(/^COPY (?!--from).*\n/gm, '').replace('USER', `${copies}\nUSER`),
      {
        root,
        'configs/production.json': '{"http":{"port":8797}}',
        '.nvmrc': '24.23.0\n',
        'package.json': JSON.stringify({
          engines: { node: '>=24.11.1' },
          scripts: {
            image: `docker build --file docker/Dockerfile --tag api ${folder}`,
          },
        }),
        ...(ignore && { 'docker/Dockerfile.dockerignore': ignore }),
      },
    );
    return issues;
  };
  const LOCK = 'COPY pnpm-lock.yaml ./';
  assert.deepEqual(await said(LOCK, '..'), []);
  says(await said(LOCK, '.'), /^It copies pnpm-lock\.yaml, which is not in \., /);
  says(await said('COPY src ./src', '..'), /^It copies src, which is not in \.\./);
  assert.deepEqual(await said('COPY api/src ./src', '..', '*\n!api/src\n'), []);
  assert.deepEqual(await said('COPY api/src ./src', '..', '*\n!**/src\n'), []);
  assert.deepEqual(await said('COPY . .', '..', '*\n!**/src\n'), []);
  assert.deepEqual(await said('COPY api ./', '..', '*\n!api/src\n'), []);
  says(
    await said('COPY --chown=node api/src ./src', '..', '*\n!src\n'),
    /^It copies api\/src, which Dockerfile\.dockerignore leaves out/,
  );
  says(
    await said('COPY \\\n  api/package.json \\\n  none.json ./', '..'),
    /^It copies none\.json/,
  );
  // What is said by a variable is not known.
  assert.deepEqual(await said('COPY $PROJECT/src ./src', '..'), []);
  assert.deepEqual(await said('COPY none ./', '"$ROOT"'), []);
});

test("an environment's settings are those the schema says, each as it says", async () => {
  const local = JSON.parse(
    await readFile(path.join(cinemaRoot, 'configs/local.json'), 'utf8'),
  );
  const said = (settings) =>
    saidOf(config, 'configs/staging.json', JSON.stringify(settings), {
      root: cinemaRoot,
    });
  assert.deepEqual(await said(local), []);
  says(
    await said({ ...local, http: { ...local.http, port: '8797' } }),
    /^http\.port: .*expected number.* src\/config\.ts says what a setting is\.$/,
  );
  says(
    await said({ ...local, logLevl: 'info' }),
    /^The file: Unrecognized key/,
  );
  says(
    await saidOf(config, 'configs/staging.json', '{', { root: cinemaRoot }),
    /^It is not JSON\.$/,
  );
});

test("the example of a program's environment has the variables its schema says, and no other", async () => {
  const schema = await readFile(
    path.join(cinemaRoot, 'src/envs/serve.ts'),
    'utf8',
  );
  const own = await readFile(
    path.join(cinemaRoot, 'envs/serve.env.example'),
    'utf8',
  );
  const said = (text, prog = 'serve') =>
    saidOf(example, `envs/${prog}.env.example`, text, {
      captures: { program: prog },
      'src/envs/serve.ts': schema,
    });
  assert.deepEqual(await said(own), []);
  says(
    await said(own.replace(/^DATABASE_URL=.*\n/m, '')),
    /^DATABASE_URL is not here, and src\/envs\/serve\.ts reads it/,
  );
  says(
    await said(`${own}HTTP_PORT=8797\n`),
    /^HTTP_PORT is not read by src\/envs\/serve\.ts/,
  );
  says(await said(own, 'report'), /^There is no src\/envs\/report\.ts/);
});

test('Node is one exact version, workflow runs verify, and hook runs check', async () => {
  assert.deepEqual(await saidOf(node, '.nvmrc', '24.23.0\n'), []);
  says(await saidOf(node, '.nvmrc', '24\n'), /^It says Node's exact version/);

  const goodWorkflow = `jobs:
  verify:
    steps:
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
      - run: pnpm install --frozen-lockfile --ignore-scripts
      - run: pnpm run verify
`;
  assert.deepEqual(
    await saidOf(workflow, '.github/workflows/verify.yml', goodWorkflow),
    [],
  );
  says(
    await saidOf(
      workflow,
      '.github/workflows/verify.yml',
      goodWorkflow.replace('pnpm run verify', 'pnpm test'),
    ),
    /^A job runs all of it/,
  );
  assert.deepEqual(
    await saidOf(commit, '.githooks/pre-commit', '#!/bin/sh\npnpm run check\n'),
    [],
  );
  says(
    await saidOf(commit, '.githooks/pre-commit', '#!/bin/sh\ntrue\n'),
    /^It runs `npm run check`/,
  );
});

test('what is built is src/, by the settings the types are checked by', async () => {
  const own = JSON.parse(
    await readFile(path.join(cinemaRoot, 'tsconfig.build.json'), 'utf8'),
  );
  const said = (settings) =>
    saidOf(build, 'tsconfig.build.json', JSON.stringify(settings));
  assert.deepEqual(await said(own), []);
  says(
    await said({ ...own, extends: undefined }),
    /^It extends \.\/tsconfig\.json/,
  );
  says(
    await said({
      ...own,
      compilerOptions: { ...own.compilerOptions, strict: false },
    }),
    /^strict is a setting of tsconfig\.json/,
  );
});

test('dependabot proposes npm and github-actions, and postgres layer ignores pglite', async () => {
  const dep = `version: 2
updates:
  - package-ecosystem: npm
  - package-ecosystem: github-actions
    ignore:
      - dependency-name: '@electric-sql/pglite'
`;
  assert.deepEqual(await saidOf(baseUpdates, '.github/dependabot.yml', dep), []);
  assert.deepEqual(await saidOf(pgUpdates, '.github/dependabot.yml', dep), []);
  says(
    await saidOf(
      pgUpdates,
      '.github/dependabot.yml',
      dep.replace("@electric-sql/pglite", 'other'),
    ),
    /^It leaves @electric-sql\/pglite alone/,
  );
});

test('an integration test asks a database of its own, by what the API connects by', async () => {
  const said = (text) =>
    saidOf(together, 'test/integration/orders.test.ts', text);
  assert.deepEqual(
    await said(
      "import { testDatabase } from '../support/database.js';\nimport { connect } from 'hono-espalier/postgres';\nconst { url } = await testDatabase();\nconnect(url);",
    ),
    [],
  );
  says(
    await said("import pg from 'pg';"),
    /^It asks the database of testDatabase\(\).*never by pg itself\.$/,
  );
  says(
    await said("connect('postgres://api:api@127.0.0.1:5462/api');"),
    /^It names no database/,
  );
});

test('a middleware is one declared with middleware, named as its file, and has a test', async () => {
  const own =
    "import { middleware } from 'hono-espalier/http';\nimport type { Context } from '#src/types.js';\nexport const signedIn = middleware({ answers: {}, run });";
  const captures = { middleware: 'signedIn' };
  assert.deepEqual(
    await saidOf(throughBase, 'src/middlewares/signedIn.ts', own, { captures }),
    [],
  );
  assert.deepEqual(
    await saidOf(throughPg, 'src/middlewares/signedIn.ts', own, { captures }),
    [],
  );
  says(
    await saidOf(
      throughBase,
      'src/middlewares/signedIn.ts',
      own.replace('middleware({ answers: {}, run })', '{ answers: {}, run }'),
      { captures },
    ),
    /^It is declared with middleware of hono-espalier\/http/,
  );
  says(
    await saidOf(
      throughPg,
      'src/middlewares/signedIn.ts',
      `import { users } from '#src/clients/users/client.js';\n${own}`,
      { captures },
    ),
    /A middleware is of the library and what is shared/,
  );
  const tree = { 'src/middlewares/signedIn.ts': own };
  says(
    await saidOfAll(tested, tree),
    /^src\/middlewares\/signedIn\.ts: This middleware has no test/,
  );
});
