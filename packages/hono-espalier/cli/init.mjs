/**
 * Scaffolds a new governed API built on `hono-espalier`:
 *   hono-espalier init <dir> [--name <pkg>] [--npm | --pnpm] [--workspace] [--postgres] [--with-migrations]
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = dirname(HERE);
const PKG = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'));

const USAGE =
  'Usage: hono-espalier init <directory> [--name <pkg>] [--npm | --pnpm] [--workspace] [--postgres] [--with-migrations]';
const PART = '[a-z][a-z0-9]*(-[a-z0-9]+)*';
const PACKAGE_NAME = new RegExp(`^(@${PART}/)?${PART}$`);

const args = process.argv.slice(2);
let targetDir;
let explicitName;
let manager = 'pnpm';
let workspace = false;
let postgres = false;
let withMigrations = false;

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--npm') manager = 'npm';
  else if (arg === '--pnpm') manager = 'pnpm';
  else if (arg === '--workspace') workspace = true;
  else if (arg === '--postgres') postgres = true;
  else if (arg === '--with-migrations') {
    postgres = true;
    withMigrations = true;
  } else if (arg === '--name' && args[i + 1] !== undefined) {
    explicitName = args[++i];
  } else if (arg === '--help' || arg === '-h') {
    console.log(USAGE);
    process.exit(0);
  } else if (!arg.startsWith('-') && !targetDir) {
    targetDir = arg;
  } else {
    console.error(`Unknown argument: ${arg}\n${USAGE}`);
    process.exit(1);
  }
}

if (!targetDir) {
  console.error(USAGE);
  process.exit(1);
}

const dest = resolve(process.cwd(), targetDir);
const derivedName =
  basename(dest)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'my-api';
const name = explicitName ?? derivedName;
if (!PACKAGE_NAME.test(name)) {
  console.error(`Invalid package name "${name}".\n${USAGE}`);
  process.exit(1);
}
const slug = name.startsWith('@') ? name.slice(1).replace('/', '-') : name;

if (existsSync(dest) && existsSync(join(dest, 'package.json'))) {
  console.error(`Target directory ${dest} already contains a package.json.`);
  process.exit(1);
}

mkdirSync(dest, { recursive: true });

const write = (rel, content) => {
  const full = join(dest, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
};

const runCmd = manager === 'pnpm' ? 'pnpm run' : 'npm run';
const nodeVersion = '24.23.0';
const PNPM = 'pnpm@12.11.2';
const extendsTarget = withMigrations
  ? 'hono-espalier/espalier/postgres-migrations'
  : postgres
    ? 'hono-espalier/espalier/postgres'
    : 'hono-espalier/espalier';

// 1. package.json
const scripts = {
  ...(!workspace && { hooks: 'git config core.hooksPath .githooks' }),
  serve:
    'tsx --env-file-if-exists=envs/serve.env --import ./src/bin/shared/tracing.ts src/bin/serve.ts',
  build: 'tsc -p tsconfig.build.json',
  'build:wire': 'hono-espalier build-wire',
  ...(postgres && {
    'db:up': 'docker compose up -d --wait',
    'db:down': 'docker compose down',
    'db:reset':
      'tsx --env-file-if-exists=envs/serve.env node_modules/hono-espalier/cli/db-reset.mjs',
  }),
  ...(withMigrations && {
    'db:types': 'hono-espalier db-types',
    'db:types:check': 'hono-espalier db-types --check',
  }),
  image: `docker build --file docker/Dockerfile --tag ${slug} ${workspace ? '../..' : '.'}`,
  routes: 'hono-espalier routes',
  'routes:check': 'hono-espalier routes --check',
  openapi: 'hono-espalier openapi',
  'openapi:check': 'hono-espalier openapi --check',
  'openapi:breaks': 'hono-espalier openapi-breaks',
  fmt: 'prettier --write .',
  'fmt:check': 'prettier --check .',
  typecheck: 'tsc -p tsconfig.json',
  lint: 'hono-espalier lint',
  'architecture:unlock': 'hono-espalier lint --unlock',
  'lint:code': 'eslint . --max-warnings 0',
  guidance: 'espalier build',
  'guidance:check': 'espalier build --check',
  test: 'node --import tsx --test --test-isolation=none --test-timeout=60000 "test/unit/**/*.test.ts"',
  ...(postgres && {
    'test:integration':
      'node --import tsx --test --test-concurrency=1 "test/integration/**/*.test.ts"',
  }),
  untested: 'hono-espalier untested',
  check: [
    `${runCmd} routes:check`,
    `${runCmd} openapi:check`,
    ...(withMigrations ? [`${runCmd} db:types:check`] : []),
    `${runCmd} lint`,
    `${runCmd} guidance:check`,
    `${runCmd} fmt:check`,
    `${runCmd} typecheck`,
    `${runCmd} lint:code`,
    `${runCmd} test`,
  ].join(' && '),
  verify: postgres
    ? `${runCmd} db:up && ${runCmd} check && ${runCmd} test:integration`
    : `${runCmd} check`,
};

const dependencies = {
  '@hono/node-server': PKG.dependencies['@hono/node-server'],
  '@hono/zod-openapi': PKG.dependencies['@hono/zod-openapi'],
  'hono-espalier': PKG.version,
  ...(postgres && {
    kysely: PKG.devDependencies.kysely,
    pg: PKG.devDependencies.pg,
  }),
  pino: PKG.dependencies.pino,
  zod: PKG.dependencies.zod,
};

const devDependencies = {
  ...(postgres && {
    '@electric-sql/pglite': PKG.devDependencies['@electric-sql/pglite'],
  }),
  '@types/node': PKG.devDependencies['@types/node'],
  ...(postgres && {
    '@types/pg': PKG.devDependencies['@types/pg'],
  }),
  eslint: PKG.devDependencies.eslint,
  espalier: PKG.dependencies.espalier,
  ...(withMigrations && {
    'kysely-codegen': PKG.devDependencies['kysely-codegen'],
  }),
  ...(postgres && {
    'pgsql-parser': PKG.devDependencies['pgsql-parser'],
  }),
  prettier: PKG.dependencies.prettier,
  tsx: PKG.dependencies.tsx,
  typescript: PKG.dependencies.typescript,
};

write(
  'package.json',
  JSON.stringify(
    {
      name,
      private: true,
      version: '0.1.0',
      type: 'module',
      // The workflow's pnpm/action-setup and the image's corepack take pnpm's version from here.
      ...(manager === 'pnpm' && !workspace && { packageManager: PNPM }),
      engines: { node: '>=24.11.1' },
      imports: { '#src/*': './dist/*' },
      scripts,
      prettier: { singleQuote: true },
      dependencies,
      devDependencies,
    },
    null,
    2,
  ) + '\n',
);

// 2. Espalier config & local overlay root
write(
  'espalier.config.yaml',
  `name: ${slug}

extends: "${extendsTarget}"

root: espalier

ignoreFiles:
  - .gitignore

lint:
  jobs: 1

build:
  filename: AGENTS.md

skip:
  - AGENTS.MD
  - AGENTS.md
  - .git
  - .gitkeep
`,
);
write('espalier/.gitkeep', '');

write(
  '.espalierignore',
  `# Git metadata; not a repository path.
.git

# What keeps a folder in git while it is empty.
.gitkeep
`,
);

write(
  '.gitignore',
  `node_modules/
dist/
coverage/
envs/*.env
!envs/*.env.example
*.tsbuildinfo
`,
);

write(
  '.prettierignore',
  `# Written by build.
dist
# Written by espalier build.
AGENTS.md
AGENTS.MD
`,
);

// 3. Tool presets
write(
  'eslint.config.js',
  `// @ts-check
import { defineEslintConfig } from 'hono-espalier/eslint';

export default defineEslintConfig({
  tsconfigRootDir: import.meta.dirname,${postgres ? '\n  postgres: true,' : ''}
});
`,
);

write(
  'tsconfig.json',
  JSON.stringify(
    {
      extends: 'hono-espalier/tsconfig.json',
      compilerOptions: {
        paths: { '#src/*': ['./src/*'] },
      },
      include: [
        'src',
        'test',
        'eslint.config.js',
        ...(postgres ? ['database.config.ts'] : []),
      ],
    },
    null,
    2,
  ) + '\n',
);

write(
  'tsconfig.build.json',
  JSON.stringify(
    {
      extends: './tsconfig.json',
      compilerOptions: {
        noEmit: false,
        rootDir: 'src',
        outDir: 'dist',
        sourceMap: true,
      },
      include: ['src'],
    },
    null,
    2,
  ) + '\n',
);

// 4. Configs & envs
const makeConfig = (httpPort, metricsPort, logLevel) =>
  JSON.stringify(
    {
      logLevel,
      http: {
        host: '127.0.0.1',
        port: httpPort,
        mostBodyBytes: 1048576,
        proxies: 0,
        origins: '*',
      },
      metrics: {
        host: '127.0.0.1',
        port: metricsPort,
      },
      ...(postgres && {
        database: {
          pool: 10,
          silenceMs: 30000,
        },
      }),
    },
    null,
    2,
  ) + '\n';

write('configs/local.json', makeConfig(8797, 9097, 'info'));
write(
  'configs/production.json',
  JSON.stringify(
    {
      logLevel: 'info',
      http: {
        host: '0.0.0.0',
        port: 8797,
        mostBodyBytes: 1048576,
        proxies: 0,
        origins: '*',
      },
      metrics: {
        host: '0.0.0.0',
        port: 9097,
      },
      ...(postgres && {
        database: {
          pool: 10,
          silenceMs: 30000,
        },
      }),
    },
    null,
    2,
  ) + '\n',
);
write('configs/test.json', makeConfig(0, 0, 'silent'));

write(
  'envs/serve.env.example',
  `ENVIRONMENT=local
${postgres ? 'DATABASE_URL=postgres://api:api@127.0.0.1:5462/api\n' : ''}`,
);

// 5. Docker
const installAll =
  manager === 'pnpm'
    ? 'RUN corepack enable && pnpm install --frozen-lockfile --ignore-scripts'
    : 'RUN npm ci --ignore-scripts';
const installProd =
  manager === 'pnpm'
    ? 'RUN corepack enable && pnpm install --frozen-lockfile --prod --ignore-scripts'
    : 'RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force';
const lockfile = manager === 'pnpm' ? 'pnpm-lock.yaml' : 'package-lock.json';

write(
  'docker/Dockerfile',
  `# The API, as an image.
FROM node:${nodeVersion}-alpine AS build
WORKDIR /api
COPY package.json ${lockfile} tsconfig.json tsconfig.build.json ./
${installAll}
COPY src ./src
RUN ${runCmd} build

FROM node:${nodeVersion}-alpine
ENV NODE_ENV=production
WORKDIR /api
COPY package.json ${lockfile} ./
${installProd}
COPY configs ./configs
COPY --from=build /api/dist ./dist
USER node
EXPOSE 8797
ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]
CMD ["dist/bin/serve.js"]
`,
);

write(
  'docker/Dockerfile.dockerignore',
  `# Nothing is sent to the build but what the image is made of.
*
!package.json
!${lockfile}
!tsconfig.json
!tsconfig.build.json
!configs
!src
**/AGENTS.md
`,
);

// 6. Optional postgres infrastructure
if (postgres) {
  write(
    'compose.yaml',
    `name: ${slug}

services:
  db:
    image: postgres:18.7-alpine
    environment:
      POSTGRES_USER: api
      POSTGRES_PASSWORD: api
      POSTGRES_DB: api
    ports:
      - '127.0.0.1:5462:5432'
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U api -d api']
      interval: 1s
      timeout: 3s
      retries: 60
`,
  );

  write(
    'database.config.ts',
    withMigrations
      ? `import { ways } from 'hono-espalier/postgres';
import type { Source } from 'hono-espalier/postgres';

export default {
  migrations: ['migrations/*.sql'],
  up: ways.goose,
  tables: ['public.*'],
} satisfies Source;
`
      : `import type { Source } from 'hono-espalier/postgres';

export default {
  // TODO: point at the migrations package or folder, e.g. '../db/migrations/*.sql'.
  migrations: [],
} satisfies Source;
`,
  );

  if (withMigrations) {
    write('migrations/.gitkeep', '');
    write(
      'src/database/types.gen.ts',
      `/** Generated by \`npm run db:types\`. It is never edited. */\nexport interface DB {}\n`,
    );
  }

  write(
    'src/database/types.ts',
    withMigrations
      ? `/** The types of a connection to this API's database, of the generated tables. */
import type {
  Database as Connection,
  Db as Queryable,
  Pool,
} from 'hono-espalier/postgres';
import type { DB } from './types.gen.js';

export type { DB, Pool };

/** A connection as a program has it, with all it can do. */
export type Database = Connection<DB>;

/** What a query is given, the pool or a transaction alike: it reads and writes rows, and never the schema. */
export type Db = Queryable<DB>;
`
      : `/** The types of a connection to this API's database. */
import type {
  Database as Connection,
  Db as Queryable,
  Pool,
} from 'hono-espalier/postgres';

/** The tables of the database: import \`DB\` (and any domain types) from the package that owns the schema. */
export type DB = Record<string, never>;

export type { Pool };

/** A connection as a program has it, with all it can do. */
export type Database = Connection<DB>;

/** What a query is given, the pool or a transaction alike: it reads and writes rows, and never the schema. */
export type Db = Queryable<DB>;
`,
  );
}

// 7. Standalone repo files
if (!workspace) {
  write('.nvmrc', `${nodeVersion}\n`);
  write(
    '.githooks/pre-commit',
    `#!/bin/sh
# Runs check before each commit; install once per clone with \`${runCmd} hooks\`.
output=$(${runCmd} check 2>&1)
status=$?
if [ $status -ne 0 ]; then
  printf '%s\\n' "$output"
  exit $status
fi
`,
  );
  chmodSync(join(dest, '.githooks/pre-commit'), 0o755);

  const pnpmStep =
    manager === 'pnpm' ? '      - uses: pnpm/action-setup@v4\n' : '';
  const ciInstall =
    manager === 'pnpm'
      ? 'pnpm install --frozen-lockfile --ignore-scripts'
      : 'npm ci --ignore-scripts';
  // npm takes what follows `--` as the script's own arguments; pnpm hands the `--` to the script as well.
  const lintCmd = manager === 'pnpm' ? 'pnpm run lint' : 'npm run lint --';

  write(
    '.github/workflows/verify.yml',
    `name: Verify

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
${pnpmStep}      - uses: actions/setup-node@v6
        with:
          node-version-file: .nvmrc
      - run: ${ciInstall}
      - run: ${runCmd} verify

  locks:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0
${pnpmStep}      - uses: actions/setup-node@v6
        with:
          node-version-file: .nvmrc
      - run: ${ciInstall}
      - run: ${lintCmd} --base "origin/$GITHUB_BASE_REF"
`,
  );

  write(
    '.github/dependabot.yml',
    `version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
${
  postgres
    ? `    ignore:
      - dependency-name: '@electric-sql/pglite'
`
    : ''
}  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
`,
  );
}

// 8. Source files
write(
  'src/config.ts',
  `/**
 * What the project decides and a deployment may decide otherwise, none of it secret: a file of \`configs/\`
 * for each environment, \`configs/local.json\`, read by this schema as a program starts.
 */
import { z } from 'zod';

const httpSchema = z
  .strictObject({
    host: z.string().min(1).describe('The address the API listens on.'),
    port: z
      .number()
      .int()
      .min(0)
      .max(65535)
      .describe('The port it listens on; 0 is any that is free.'),
    mostBodyBytes: z
      .number()
      .int()
      .positive()
      .describe('The most bytes a body has. A longer one is refused.'),
    proxies: z
      .number()
      .int()
      .min(0)
      .describe(
        'How many proxies are in front of the API, each of which says in X-Forwarded-For where it was asked from.',
      ),
    origins: z
      .union([
        z.literal('*'),
        z
          .array(
            z.string().refine((url) => URL.parse(url)?.origin === url, {
              error:
                'An origin is a scheme, a host and a port where it has one, and nothing after.',
            }),
          )
          .readonly(),
      ])
      .describe(
        'The origins whose pages may ask the API, or "*" for those of any.',
      ),
  })
  .readonly()
  .describe('How the API is served.');

const metricsSchema = z
  .strictObject({
    host: z.string().min(1).describe('The address the metrics are served on.'),
    port: z
      .number()
      .int()
      .min(0)
      .max(65535)
      .describe('The port metrics are served on at /metrics.'),
  })
  .readonly()
  .describe('How the program’s metrics are served.');
${
  postgres
    ? `
const databaseSchema = z
  .strictObject({
    pool: z.number().int().positive().describe('Connections held at most.'),
    silenceMs: z
      .number()
      .int()
      .positive()
      .describe(
        'How long a request waits for the database to say anything, in milliseconds.',
      ),
  })
  .readonly()
  .describe('How the database is asked.');
`
    : ''
}
export const configSchema = z
  .strictObject({
    logLevel: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .describe('The least of what is logged.'),
    http: httpSchema,
    metrics: metricsSchema,${postgres ? '\n    database: databaseSchema,' : ''}
  })
  .readonly()
  .describe('The settings of one environment.');
`,
);

write(
  'src/envs/serve.ts',
  `import { environmentSchema } from 'hono-espalier/settings';
import { z } from 'zod';

/** What the machine sets for the API. */
export const serveEnvSchema = z.object({
  ENVIRONMENT: environmentSchema,${
    postgres
      ? '\n  /** The PostgreSQL the API reads and writes. */\n  DATABASE_URL: z.url(),'
      : ''
  }
});
`,
);

write(
  'src/types.ts',
  `/** The types of what the API stands on, which a program makes once, gives it, and closes. */
import type { Answered } from 'hono-espalier/programs';
import type { Logger } from 'pino';
import type { z } from 'zod';
import type { configSchema } from './config.js';${
    postgres ? "\nimport type { Db, Pool } from './database/types.js';" : ''
  }
import type { serveEnvSchema } from './envs/serve.js';

/** The settings of an environment, of its file in \`configs/\`. */
export type Config = z.infer<typeof configSchema>;

/** What the machine sets for the API. */
export type ServeEnv = z.infer<typeof serveEnvSchema>;

/** A client of each service the API asks, by the name a handler has it by: none yet, \`{ readonly prices: Prices }\` with one. */
export type Clients = object;

/** A handler's, whatever its method: the log, and the clients, which only a program closes. */
type Shared = {
  readonly log: Logger;
} & { readonly [Name in keyof Clients]: Omit<Clients[Name], 'close'> };

/** What a handler is given, whatever its method, before what the middlewares it is behind add and take. */
export type Context = ${postgres ? 'Shared & { readonly db: Pool<Db> }' : 'Shared'};

/** What the API is given, to give each handler its own of it. */
export type Dependencies = Context & {
  /** Told of each request once it is answered, where the program measures them. */
  readonly answered?: (request: Answered) => void;
  /** The most bytes a body has. */
  readonly mostBodyBytes: number;
  /** How many proxies are in front, which say where a request was asked from. */
  readonly proxies: number;
  /** Says when the program is stopping, which ends what it still answers with for as long as it is listened to. */
  readonly stopped?: AbortSignal;
  /** The origins whose pages may ask, or \`*\` for those of any. */
  readonly origins: '*' | readonly string[];
};
`,
);

write(
  'src/middlewares/uncached.ts',
  `import { middleware } from 'hono-espalier/http';
import type { Next } from 'hono-espalier/http';
import type { Context } from '#src/types.js';

/** Tells callers and caches not to keep an answer unless its endpoint set Cache-Control itself. */
export const uncached = middleware({
  answers: {},
  run: async (_: Context, __, next: Next) => {
    const answer = await next();
    const has = Object.keys(answer.headers).some(
      (name) => name.toLowerCase() === 'cache-control',
    );
    return has
      ? answer
      : {
          ...answer,
          headers: { ...answer.headers, 'Cache-Control': 'no-store' },
        };
  },
});
`,
);

write(
  'src/methods.ts',
  `import { methods } from 'hono-espalier/http';
import { uncached } from './middlewares/uncached.js';
import type { Context } from './types.js';

/** Behind nothing but default no-store caching. */
export const open = methods<Context>().through(uncached);

export const { GET, POST, PUT, PATCH, DELETE } = open;
`,
);

write(
  'src/shared/schemas/errors.ts',
  `/** The shape of every error the API answers with. */
import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';

export const errorNamed = <const Code extends string>(
  code: Code,
  about: string,
) =>
  z
    .object({
      error: z.literal(code).describe('What went wrong, as a code.'),
      message: z.string().describe('What went wrong, for whoever reads it.'),
    })
    .readonly()
    .describe(about) satisfies JsonSchema;

export const badRequestSchema = errorNamed(
  'badRequest',
  'A parameter or the body did not read.',
) satisfies JsonSchema;
export const notFoundSchema = errorNamed(
  'notFound',
  'There is no such route.',
) satisfies JsonSchema;
export const otherMethodSchema = errorNamed(
  'otherMethod',
  'This path does not take this method.',
) satisfies JsonSchema;
export const tooLargeSchema = errorNamed(
  'tooLarge',
  'The body is longer than the API takes.',
) satisfies JsonSchema;
export const otherTypeSchema = errorNamed(
  'otherType',
  'The body is not of a type this endpoint takes.',
) satisfies JsonSchema;
export const internalSchema = errorNamed(
  'internal',
  'Something went wrong on the server.',
) satisfies JsonSchema;
`,
);

write(
  'src/shared/schemas/stored.wire.ts',
  `/** Wire forms of stored values as JSON clients receive them. */
import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';

/** A point in time, written in ISO 8601 UTC. */
export const momentSchema = z.iso.datetime() satisfies JsonSchema;
`,
);

write(
  'src/shared/schemas/stored.ts',
  `/** Codecs between JSON wire forms and server-side values. */
import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';
import * as wire from './stored.wire.js';

/** A point in time, as a Date on the server and ISO 8601 text in JSON. */
export const momentSchema = z.codec(wire.momentSchema, z.date(), {
  decode: (text) => new Date(text),
  encode: (at) => at.toISOString(),
}) satisfies JsonSchema;
`,
);

write(
  'src/app.ts',
  `/** The HTTP API, composed. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { answering, reply, server } from 'hono-espalier/http';
import type { Routes } from 'hono-espalier/http';
import { z } from 'zod';
import { routes as own } from './routes.gen.js';
import {
  badRequestSchema,
  internalSchema,
  notFoundSchema,
  otherMethodSchema,
  otherTypeSchema,
  tooLargeSchema,
} from './shared/schemas/errors.js';
import type { Context, Dependencies } from './types.js';

const uncached = { 'Cache-Control': 'no-store' };

export function api(
  dependencies: Dependencies,
  routes: Routes<Context> = own,
): OpenAPIHono {
  const { mostBodyBytes, proxies, origins, answered, stopped, ...given } =
    dependencies;
  return server({
    info: {
      title: '${slug}',
      version: '0.1.0',
      description: 'TODO: what it serves.',
    },
    routes,
    given,
    mostBytes: mostBodyBytes,
    proxies,
    origins,
    ...(stopped && { stopped }),
    unreadable: answering({ 400: badRequestSchema }, (error: z.ZodError) =>
      reply(
        400,
        { error: 'badRequest', message: z.prettifyError(error) },
        uncached,
      ),
    ),
    tooLarge: answering({ 413: tooLargeSchema }, (most: number) =>
      reply(
        413,
        {
          error: 'tooLarge',
          message: \`The body has \${String(most)} bytes at most.\`,
        },
        uncached,
      ),
    ),
    otherType: answering({ 415: otherTypeSchema }, (types: readonly string[]) =>
      reply(
        415,
        {
          error: 'otherType',
          message: \`Send the body as \${types.join(' or ')}.\`,
        },
        uncached,
      ),
    ),
    otherMethod: answering(
      { 405: otherMethodSchema },
      (methods: readonly string[]) =>
        reply(
          405,
          {
            error: 'otherMethod',
            message: \`This path has \${methods.join(', ')}.\`,
          },
          { ...uncached, Allow: methods.join(', ') },
        ),
    ),
    unknownPath: answering({ 404: notFoundSchema }, () =>
      reply(404, { error: 'notFound', message: 'No such route.' }, uncached),
    ),
    thrown: answering({ 500: internalSchema }, () =>
      reply(
        500,
        { error: 'internal', message: 'The server failed to answer.' },
        uncached,
      ),
    ),
    headers: [],
    log: given.log,
    ...(answered && { answered }),
  });
}
`,
);

write(
  'src/bin/shared/tracing.ts',
  `import { envOf } from 'hono-espalier/settings';
import { z } from 'zod';

const { OTEL_EXPORTER_OTLP_ENDPOINT: collector } = envOf(
  z.object({
    OTEL_EXPORTER_OTLP_ENDPOINT: z.url().optional(),
  }),
  process.env,
);
if (collector !== undefined) {
  const { tracing } = await import('hono-espalier/programs');
  const sent = tracing('${slug}');
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => void sent());
}
`,
);

write(
  'src/bin/shared/dependencies.ts',
  postgres
    ? `import { connect } from 'hono-espalier/postgres';
import { closeAll, routed } from 'hono-espalier/programs';
import type { Metrics } from 'hono-espalier/programs';
import type { Logger } from 'pino';
import type { DB } from '#src/database/types.js';
import type { Clients, Config, Dependencies, ServeEnv } from '#src/types.js';

export function dependenciesOf(
  env: ServeEnv,
  config: Config,
  log: Logger,
  measured?: Metrics,
): {
  readonly dependencies: Dependencies;
  readonly close: () => Promise<void>;
} {
  const { database, http } = config;
  const db = connect<DB>(env.DATABASE_URL, {
    log,
    max: database.pool,
    longestSilenceMs: database.silenceMs,
    ...(measured && {
      counted: ({ open, idle, waiting }) => {
        measured.counted(
          'db_pool_connections',
          'Connections to the database that are open.',
          open,
        );
        measured.counted(
          'db_pool_idle_connections',
          'Connections to the database that are open and not in use.',
          idle,
        );
        measured.counted(
          'db_pool_waiting',
          'Queries waiting for a connection to the database to be free.',
          waiting,
        );
      },
    }),
  });
  const clients: Clients = {};
  return {
    dependencies: {
      log,
      db,
      answered: (request) => {
        routed(request);
        measured?.answered(request);
      },
      mostBodyBytes: http.mostBodyBytes,
      proxies: http.proxies,
      origins: http.origins,
      ...clients,
    },
    close: () =>
      closeAll({ db: { close: () => db.destroy() }, ...clients }, log),
  };
}
`
    : `import { closeAll, routed } from 'hono-espalier/programs';
import type { Metrics } from 'hono-espalier/programs';
import type { Logger } from 'pino';
import type { Clients, Config, Dependencies, ServeEnv } from '#src/types.js';

export function dependenciesOf(
  _env: ServeEnv,
  config: Config,
  log: Logger,
  measured?: Metrics,
): {
  readonly dependencies: Dependencies;
  readonly close: () => Promise<void>;
} {
  const { http } = config;
  const clients: Clients = {};
  return {
    dependencies: {
      log,
      answered: (request) => {
        routed(request);
        measured?.answered(request);
      },
      mostBodyBytes: http.mostBodyBytes,
      proxies: http.proxies,
      origins: http.origins,
      ...clients,
    },
    close: () => closeAll({ ...clients }, log),
  };
}
`,
);

write(
  'src/bin/serve.ts',
  `import { serve } from '@hono/node-server';
import { crashing, logger, metrics, stopping } from 'hono-espalier/programs';
import { configOf, envOf } from 'hono-espalier/settings';
import { api } from '#src/app.js';
import { configSchema } from '#src/config.js';
import { serveEnvSchema } from '#src/envs/serve.js';
import { dependenciesOf } from './shared/dependencies.js';

const env = envOf(serveEnvSchema, process.env);
const config = configOf(configSchema, env.ENVIRONMENT);
const log = logger(config.logLevel, '${slug}');
crashing(log);
const measured = metrics();
const { dependencies, close } = dependenciesOf(env, config, log, measured);
const stopped = stopping(log);
const measuring = await measured.serve(config.metrics);
log.info({ port: measuring.port }, 'The metrics are served.');
const server = serve(
  {
    fetch: api({ ...dependencies, stopped }).fetch,
    hostname: config.http.host,
    port: config.http.port,
  },
  ({ address, port }) => {
    log.info({ address, port }, 'The API is listening.');
  },
);
stopped.addEventListener('abort', () => {
  const idle = setInterval(() => {
    if ('closeIdleConnections' in server) server.closeIdleConnections();
  }, 50);
  server.close(() => {
    clearInterval(idle);
    void measuring.close().then(close);
  });
});
`,
);

// 9. Starter endpoints (/api/alive, plus /api/status if postgres)
write(
  'src/routes/api/alive/GET/schema.ts',
  `import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';

export const answerSchema = z
  .object({
    alive: z.literal(true).describe('The program answers.'),
  })
  .readonly()
  .describe('That the program runs.') satisfies JsonSchema;
`,
);

write(
  'src/routes/api/alive/GET/route.ts',
  `import { reply } from 'hono-espalier/http';
import { open } from '#src/methods.js';
import { answerSchema } from './schema.js';

export const route = open.GET({
  summary: 'Whether the API runs',
  description:
    'A 200 says that the program answers. No cache keeps it.',
  answers: { 200: answerSchema },
  handle: () =>
    Promise.resolve(
      reply(200, { alive: true }, { 'Cache-Control': 'no-store' }),
    ),
});
`,
);

if (postgres) {
  write(
    'src/routes/api/status/GET/schema.ts',
    `import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';
import { momentSchema } from '#src/shared/schemas/stored.js';

export const answerSchema = z
  .object({
    now: momentSchema.describe('The time by the database clock.'),
  })
  .readonly()
  .describe('That the API and its database answer.') satisfies JsonSchema;
`,
  );

  write(
    'src/routes/api/status/GET/queries.ts',
    `import type { Db } from '#src/database/types.js';

/** The current time from the database clock. */
export const clock = (db: Db): Promise<{ readonly now: Date }> =>
  // eslint-disable-next-line no-restricted-syntax -- A query of no table is always one row.
  db
    .selectNoFrom((eb) => eb.fn<Date>('now', []).as('now'))
    .executeTakeFirstOrThrow();
`,
  );

  write(
    'src/routes/api/status/GET/route.ts',
    `import { reply } from 'hono-espalier/http';
import { open } from '#src/methods.js';
import { clock } from './queries.js';
import { answerSchema } from './schema.js';

export const route = open.GET({
  summary: 'Whether the API answers',
  description:
    'The time by the database’s clock, so a 200 says that the API and its database answer. No cache keeps it.',
  answers: { 200: answerSchema },
  handle: async ({ db }) =>
    reply(200, await clock(db), { 'Cache-Control': 'no-store' }),
});
`,
  );
}

write(
  'src/routes.gen.ts',
  postgres
    ? `/** Generated by \`npm run routes\`. It is never edited. */
import type { Routes } from 'hono-espalier/http';
import { route as aliveGET } from '#src/routes/api/alive/GET/route.js';
import { route as statusGET } from '#src/routes/api/status/GET/route.js';

export const routes = {
  '/api/alive': {
    GET: aliveGET,
  },
  '/api/status': {
    GET: statusGET,
  },
} satisfies Routes;
`
    : `/** Generated by \`npm run routes\`. It is never edited. */
import type { Routes } from 'hono-espalier/http';
import { route as aliveGET } from '#src/routes/api/alive/GET/route.js';

export const routes = {
  '/api/alive': {
    GET: aliveGET,
  },
} satisfies Routes;
`,
);

// 10. Starter test support & tests
if (postgres) {
  write(
    'test/support/database.ts',
    `import { createTestDatabase } from 'hono-espalier/testing/postgres';
import type { TestDatabase } from 'hono-espalier/testing/postgres';
import source from '../../database.config.js';
import type { DB } from '../../src/database/types.js';

export const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ?? 'postgres://api:api@127.0.0.1:5462/api';

export type { TestDatabase };

export const testDatabase = (
  options: { readonly empty?: boolean } = {},
): Promise<TestDatabase<DB>> =>
  createTestDatabase<DB>(source, { adminUrl: ADMIN_URL, ...options });
`,
  );

  write(
    'test/support/pglite.ts',
    `import { createUnitDatabase } from 'hono-espalier/testing/postgres';
import source from '../../database.config.js';
import type { DB } from '../../src/database/types.js';
import { ADMIN_URL } from './database.js';

export const emptyDatabase = createUnitDatabase<DB>(source, {
  adminUrl: ADMIN_URL,
});
`,
  );
}

write(
  'test/support/context.ts',
  postgres
    ? `import {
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

type Own = { readonly [Name in keyof Context]?: Partial<Context[Name]> };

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
`
    : `import {
  arrived,
  asked,
  captureLog,
  decoded,
  withClients,
} from 'hono-espalier/testing';
import type { LogLine } from 'hono-espalier/testing';
import type { Context, Dependencies } from '../../src/types.js';

export { arrived, asked, decoded };

export type Given<Added extends object = object> = {
  readonly context: Context & Added;
  readonly dependencies: Dependencies;
  readonly logged: readonly LogLine[];
};

type Own = { readonly [Name in keyof Context]?: Partial<Context[Name]> };

export function context<Added extends object = object>(
  own: Own & Added = {} as Added,
): Given<Added> {
  const { log, logged } = captureLog();
  const given = withClients({ log, ...own }) as unknown as Context & Added;
  const dependencies = {
    log,
    ...own,
    mostBodyBytes: 100_000,
    proxies: 0,
    origins: '*',
  } as unknown as Dependencies;
  return { context: given, dependencies, logged };
}
`,
);

write(
  'test/unit/routes/api/alive/GET/route.test.ts',
  `import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { route } from '../../../../../../src/routes/api/alive/GET/route.js';
import { asked, context } from '../../../../../support/context.js';

describe('GET /api/alive', () => {
  test('200: says the program runs and is not cached', async () => {
    const given = ${postgres ? 'await ' : ''}context();
    const answer = await route.handle(given.context, asked());
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { alive: true });
    assert.equal(answer.headers['Cache-Control'], 'no-store');
  });
});
`,
);

if (postgres) {
  write(
    'test/unit/routes/api/status/GET/route.test.ts',
    `import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { route } from '../../../../../../src/routes/api/status/GET/route.js';
import { asked, context } from '../../../../../support/context.js';

describe('GET /api/status', () => {
  test('200: returns the database clock and is not cached', async () => {
    const given = await context();
    const answer = await route.handle(given.context, asked());
    assert.equal(answer.status, 200);
    assert.ok(answer.body.now instanceof Date);
    assert.equal(answer.headers['Cache-Control'], 'no-store');
  });
});
`,
  );

  write(
    'test/integration/schema.test.ts',
    `import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { sql } from 'kysely';
import { testDatabase } from '../support/database.js';

describe('the schema', () => {
  test('applies cleanly to an empty database', async () => {
    const own = await testDatabase();
    try {
      const { rows } = await sql<{ ok: number }>\`SELECT 1 AS ok\`.execute(
        own.db,
      );
      assert.equal(rows[0]?.ok, 1);
    } finally {
      await own.drop();
    }
  });
});
`,
  );
}

write(
  'test/unit/middlewares/uncached.test.ts',
  `import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { uncached } from '../../../src/middlewares/uncached.js';
import { arrived, context } from '../../support/context.js';

describe('uncached', () => {
  test('adds Cache-Control: no-store when absent and preserves an existing header', async () => {
    const given = ${postgres ? 'await ' : ''}context();
    const added = await uncached.run(given.context, arrived(), async () => ({
      status: 200,
      headers: {},
      text: '{}',
    }));
    assert.equal(added.headers['Cache-Control'], 'no-store');

    const kept = await uncached.run(given.context, arrived(), async () => ({
      status: 200,
      headers: { 'Cache-Control': 'max-age=60' },
      text: '{}',
    }));
    assert.equal(kept.headers['Cache-Control'], 'max-age=60');
  });
});
`,
);

write(
  'test/unit/shared/schemas/stored.test.ts',
  `import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { momentSchema } from '../../../../src/shared/schemas/stored.js';

describe('stored schemas', () => {
  test('momentSchema decodes and encodes ISO timestamps', () => {
    const iso = '2026-01-02T03:04:05.000Z';
    const parsed = z.decode(momentSchema, iso);
    assert.ok(parsed instanceof Date);
    assert.equal(z.encode(momentSchema, parsed), iso);
  });
});
`,
);

write(
  'README.md',
  `# ${name}

An HTTP API built on \`hono-espalier\`. What belongs where is in \`AGENTS.md\`, generated from \`espalier/\` and checked.

## Setup

\`\`\`sh
${manager === 'pnpm' ? 'pnpm install' : 'npm install'}
${runCmd} openapi
${runCmd} guidance
${runCmd} check
\`\`\`
`,
);

console.log(`Initialized ${name} in ${dest} (${extendsTarget}).`);
console.log(
  `Next steps:\n  cd ${targetDir}\n  ${manager} install\n  ${runCmd} openapi\n  ${runCmd} guidance\n  git init && git add -A && git commit -m "Initial commit"\n  ${runCmd} check`,
);
