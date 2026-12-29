/**
 * Scaffolds a new governed API built on `hono-espalier`:
 *   hono-espalier init <dir> [--name <pkg>] [--npm | --pnpm] [--workspace] [--postgres] [--with-migrations]
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { workspaceRootOf } from '../analysis/image.mjs';
import {
  EXECUTABLE,
  formatted,
  nodeVersion,
  PACKAGE_NAME,
  setupOf,
} from './setup.mjs';

const USAGE =
  'Usage: hono-espalier init <directory> [--name <pkg>] [--npm | --pnpm] [--workspace] [--postgres] [--with-migrations]';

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

if (existsSync(dest) && existsSync(join(dest, 'package.json'))) {
  console.error(
    `Target directory ${dest} already contains a package.json. To set up a project that is there, run \`hono-espalier adopt\` in it.`,
  );
  process.exit(1);
}

mkdirSync(dest, { recursive: true });

const written = [];
const write = (rel, content) => {
  written.push(rel);
  const full = join(dest, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
};

// Where the workspace is not made yet, the project is taken to be two folders under its root, as apps/my-api is.
const workspaceRoot = workspace ? workspaceRootOf(dest, manager) : undefined;
const up = workspace
  ? workspaceRoot === undefined
    ? '../..'
    : relative(dest, workspaceRoot).split(sep).join('/')
  : '.';
const at = relative(resolve(dest, up), dest).split(sep).join('/');

const { slug, runCmd, extendsTarget, tags, manifest, files } = setupOf({
  name,
  manager,
  workspace,
  postgres,
  withMigrations,
  context: up,
});
write('package.json', `${JSON.stringify(manifest, null, 2)}\n`);
for (const [file, text] of files) write(file, text);
for (const file of EXECUTABLE)
  if (files.has(file)) chmodSync(join(dest, file), 0o755);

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
const lockfile = manager === 'pnpm' ? 'pnpm-lock.yaml' : 'package-lock.json';
const RUN = `ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]
CMD ["dist/bin/serve.js"]
`;
const IGNORED =
  '# Nothing is sent to the build but what the image is made of.\n*\n';

/** Of a project by itself, which has its lockfile. */
function alone() {
  const pnpm = manager === 'pnpm';
  const installed = pnpm ? [lockfile, 'pnpm-workspace.yaml'] : [lockfile];
  const installAll = pnpm
    ? 'corepack enable && pnpm install --frozen-lockfile --ignore-scripts'
    : 'npm ci --ignore-scripts';
  const installProd = pnpm
    ? 'corepack enable && pnpm install --frozen-lockfile --prod --ignore-scripts'
    : 'npm ci --omit=dev --ignore-scripts && npm cache clean --force';
  return {
    dockerfile: `# The API, as an image.
FROM node:${nodeVersion}-alpine AS build
WORKDIR /api
COPY package.json ${installed.join(' ')} tsconfig.json tsconfig.build.json ./
RUN ${installAll}
COPY src ./src
RUN ${runCmd} build

FROM node:${nodeVersion}-alpine
ENV NODE_ENV=production
WORKDIR /api
COPY package.json ${installed.join(' ')} ./
RUN ${installProd}
COPY configs ./configs
COPY --from=build /api/dist ./dist
USER node
EXPOSE 8797
${RUN}`,
    ignore: `${IGNORED}!package.json
${installed.map((file) => `!${file}\n`).join('')}!tsconfig.json
!tsconfig.build.json
!configs
!src
**/AGENTS.md
`,
  };
}

/** Of one in a workspace of pnpm, which says by itself where the project is and what it needs of the others. */
const inPnpmWorkspace = () => ({
  dockerfile: `# The API, as an image, built from the root of the workspace. pnpm finds the project by its name, and with it
# the packages of the workspace it depends on, so no folder of the workspace is named here.
FROM node:${nodeVersion}-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --ignore-scripts --filter ${name}...
RUN pnpm --filter ${name}... run build
RUN pnpm --filter ${name} deploy --legacy --prod --ignore-scripts /prod
RUN pnpm --filter ${name} exec cp -r dist configs /prod/

FROM node:${nodeVersion}-alpine
ENV NODE_ENV=production
WORKDIR /api
COPY --from=build /prod/package.json ./
COPY --from=build /prod/node_modules ./node_modules
COPY --from=build /prod/configs ./configs
COPY --from=build /prod/dist ./dist
USER node
EXPOSE 8797
${RUN}`,
  ignore: `${IGNORED}!package.json
!pnpm-lock.yaml
!pnpm-workspace.yaml
# Of each package of the workspace. One that is built of more than these is let in here too.
!**/package.json
!**/tsconfig*.json
!**/src
!**/configs
**/node_modules
**/dist
**/*.env
**/AGENTS.md
`,
});

/** Of one in a workspace of npm, which has nothing like \`pnpm deploy\`: its folder is named. */
const inNpmWorkspace = (at) => ({
  dockerfile: `# The API, as an image, built from the root of the workspace. Where it depends on another package of the
# workspace, that is copied and built here too.
FROM node:${nodeVersion}-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY ${at}/package.json ./${at}/
RUN npm ci --ignore-scripts --workspace ${name}
COPY ${at}/tsconfig.json ${at}/tsconfig.build.json ./${at}/
COPY ${at}/src ./${at}/src
RUN npm run build --workspace ${name}

FROM node:${nodeVersion}-alpine
ENV NODE_ENV=production
WORKDIR /repo
COPY package.json package-lock.json ./
COPY ${at}/package.json ./${at}/
RUN npm ci --omit=dev --ignore-scripts --workspace ${name} && npm cache clean --force
COPY ${at}/configs ./${at}/configs
COPY --from=build /repo/${at}/dist ./${at}/dist
USER node
WORKDIR /repo/${at}
EXPOSE 8797
${RUN}`,
  ignore: `${IGNORED}!package.json
!package-lock.json
!${at}/package.json
!${at}/tsconfig.json
!${at}/tsconfig.build.json
!${at}/configs
!${at}/src
**/AGENTS.md
`,
});

const { dockerfile, ignore } = !workspace
  ? alone()
  : manager === 'pnpm'
    ? inPnpmWorkspace()
    : inNpmWorkspace(at);
write('docker/Dockerfile', dockerfile);
write('docker/Dockerfile.dockerignore', ignore);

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
      - '127.0.0.1:\${DATABASE_PORT:-5462}:5432'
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

/** A connection as a user that may make databases, at DATABASE_PORT where a machine moves it. */
export const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ??
  \`postgres://api:api@127.0.0.1:\${process.env.DATABASE_PORT ?? '5462'}/api\`;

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
${workspace ? '' : 'git init\n'}${manager === 'pnpm' ? 'pnpm install' : 'npm install'}
${runCmd} openapi
${runCmd} guidance
git add -A && git commit -m "Initial commit"
${runCmd} check
\`\`\`

## Public and private endpoints

An endpoint is public where its path has a version, such as \`/api/v1/films\`. Once it is released it may grow, and
\`lint\` refuses what breaks its callers, moving it out of its version included: that goes in \`/api/v2/\`, beside it. An
endpoint without a version is private and may change freely.

## Releasing

A release is a tag, such as \`${tags.replace('*', '1.0.0')}\`, and until the first one nothing is held. Where every merge goes live,
set \`lint.released\` in \`espalier.config.yaml\` to \`origin/main\`.${withMigrations ? ' A migration that is released does not change either.' : ''} A person allows a break
for the next commit with \`architecture:unlock\`. Before the next tag, this lists every break since the last, those allowed too:

\`\`\`sh
${manager === 'pnpm' ? 'pnpm run lint' : 'npm run lint --'} --base ${tags.replace('*', '1.0.0')}
\`\`\`
`,
);

for (const rel of written) {
  const full = join(dest, rel);
  const text = readFileSync(full, 'utf8');
  writeFileSync(full, await formatted(full, text, manifest.prettier));
}

console.log(`Initialized ${name} in ${dest} (${extendsTarget}).`);
console.log(
  `Next steps:\n  cd ${targetDir}\n${workspace ? '' : '  git init\n'}  ${manager} install\n  ${runCmd} openapi\n  ${runCmd} guidance\n  git add -A && git commit -m "Initial commit"\n  ${runCmd} check`,
);
console.log(
  `A release is a tag, ${tags}, and nothing is held before the first. If every merge goes live, set lint.released in espalier.config.yaml to origin/main once that branch is there.`,
);
if (workspace && workspaceRoot === undefined)
  console.log(
    `No workspace of ${manager} is above ${dest} yet, so \`image\` builds from ${up}. If its root is another folder, say so in package.json${manager === 'npm' ? ' and docker/' : ''}; \`lint\` finds it where they differ.`,
  );
