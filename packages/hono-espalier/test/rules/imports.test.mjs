/** What each folder may import across both pure-HTTP and Postgres layers. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as httpApp from '../../espalier/http/rules/src/app.ts.mjs';
import * as httpMethods from '../../espalier/http/rules/src/methods.ts.mjs';
import * as httpRoute from '../../espalier/http/rules/src/routes/[segment]+/route.ts.mjs';
import * as httpContext from '../../espalier/http/rules/src/types.ts.mjs';
import * as pgApp from '../../espalier/postgres-base/rules/src/app.ts.mjs';
import * as pgDatabase from '../../espalier/postgres-base/rules/src/database/[...path]/below-all.mjs';
import * as pgMethods from '../../espalier/postgres-base/rules/src/methods.ts.mjs';
import * as pgQueries from '../../espalier/postgres-base/rules/src/routes/[segment]+/queries.ts.mjs';
import * as pgRoute from '../../espalier/postgres-base/rules/src/routes/[segment]+/route.ts.mjs';
import * as pgSharedFunction from '../../espalier/postgres-base/rules/src/shared/functions/[function@camel].ts.mjs';
import * as pgSharedQuery from '../../espalier/postgres-base/rules/src/shared/queries/[query@camel].ts.mjs';
import * as pgSharedSql from '../../espalier/postgres-base/rules/src/shared/sql/[function@camel].ts.mjs';
import * as pgStored from '../../espalier/postgres-base/rules/src/shared/schemas/stored.ts.mjs';
import * as pgContext from '../../espalier/postgres-base/rules/src/types.ts.mjs';
import * as client from '../../espalier/base/rules/src/clients/[service@kebab]/client.ts.mjs';
import * as clientSchema from '../../espalier/base/rules/src/clients/[service@kebab]/schema.ts.mjs';
import * as clientTypes from '../../espalier/base/rules/src/clients/[service@kebab]/types.ts.mjs';
import * as schema from '../../espalier/base/rules/src/routes/[segment]+/schema.ts.mjs';
import * as endpointTypes from '../../espalier/base/rules/src/routes/[segment]+/types.ts.mjs';
import * as sharedSchema from '../../espalier/base/rules/src/shared/schemas/[subject@camel].ts.mjs';
import { saidOf, says } from './rules.mjs';

const ENDPOINT = 'src/routes/api/orders/[order]/GET';
const segment = ['api', 'orders', '[order]', 'GET'];

const FOLDERS = [
  {
    name: 'http route.ts',
    rule: httpRoute,
    path: `${ENDPOINT}/route.ts`,
    captures: { segment },
    body: 'export const route = GET({});',
    accepts: [
      "import { answerSchema } from './schema.js';",
      "import { reply } from 'hono-espalier/http';",
      "import { GET } from '#src/methods.js';",
    ],
    refuses: [
      "import { totalOf } from './queries.js';",
      "import { page } from 'hono-espalier/postgres';",
      "import { createClient } from 'a-package';",
    ],
  },
  {
    name: 'postgres route.ts',
    rule: pgRoute,
    path: `${ENDPOINT}/route.ts`,
    captures: { segment },
    body: 'export const route = GET({});',
    accepts: [
      "import { answerSchema } from './schema.js';",
      "import { totalOf } from './queries.js';",
      "import { reply } from 'hono-espalier/http';",
      "import { page } from 'hono-espalier/postgres';",
      "import { GET } from '#src/methods.js';",
      "import { orderOf } from '#src/shared/queries/orderOf.js';",
      "import { orderNumber } from '#src/database/domains.js';",
    ],
    refuses: [
      "import { createClient } from 'a-package';",
      "import type { Client } from 'a-package';",
      "import { changeOrder } from '#src/routes/api/orders/[order]/PATCH/queries.js';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.js';",
      "import { reviews } from '#src/clients/reviews/client.js';",
      "import { arrayOf } from '#src/shared/sql/arrayOf.js';",
      "import type { Kysely } from 'kysely';",
      "import { logger } from 'hono-espalier/programs';",
    ],
  },
  {
    name: 'postgres queries.ts',
    rule: pgQueries,
    path: `${ENDPOINT}/queries.ts`,
    accepts: [
      "import type { Body } from './types.js';",
      "import type { Db } from '#src/database/types.js';",
      "import { orderNumber } from '#src/database/domains.js';",
      "import { arrayOf } from '#src/shared/sql/arrayOf.js';",
      "import type { Headers } from 'hono-espalier/http';",
      "import type { NotNull } from 'kysely';",
    ],
    refuses: [
      "import { bodySchema } from './schema.js';",
      "import type { Reviews } from '#src/clients/reviews/types.js';",
      "import { reply } from 'hono-espalier/http';",
      "import type { Context } from 'hono';",
      "import { createClient } from 'a-package';",
      "import { cors } from 'hono/cors';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.js';",
    ],
  },
  {
    name: 'endpoint schema.ts',
    rule: schema,
    path: `${ENDPOINT}/schema.ts`,
    captures: { segment },
    body: 'export const paramsSchema = z.object({ order: z.string() });',
    accepts: [
      "import { z } from 'zod';",
      "import type { JsonSchema } from 'hono-espalier/schema';",
      "import { cursorOf } from '#src/shared/schemas/cursor.js';",
      "export { orderSchema as answerSchema } from '#src/shared/schemas/orders.js';",
    ],
    refuses: [
      "import { orderNumber } from '#src/database/domains.js';",
      "export { answerSchema } from '#src/routes/api/orders/[order]/items/GET/schema.js';",
      "import { parse } from 'a-package';",
      "import { reply } from 'hono-espalier/http';",
    ],
  },
  {
    name: 'endpoint types.ts',
    rule: endpointTypes,
    path: `${ENDPOINT}/types.ts`,
    accepts: [
      "import type { z } from 'zod';",
      "import type { answerSchema } from './schema.js';",
    ],
    refuses: [
      "import { answerSchema } from './schema.js';",
      "import type { OrderNumber } from '#src/database/types.js';",
    ],
  },
  {
    name: 'http src/types.ts',
    rule: httpContext,
    path: 'src/types.ts',
    accepts: [
      "import type { Logger } from 'pino';",
      "import type { Answered } from 'hono-espalier/programs';",
      "import type { Reviews } from './clients/reviews/types.js';",
    ],
    refuses: [
      "import type { Pool } from './database/types.js';",
      "import { reviews } from './clients/reviews/client.js';",
      "import type { Client } from 'a-package';",
    ],
  },
  {
    name: 'postgres src/types.ts',
    rule: pgContext,
    path: 'src/types.ts',
    accepts: [
      "import type { Logger } from 'pino';",
      "import type { Answered } from 'hono-espalier/programs';",
      "import type { Reviews } from './clients/reviews/types.js';",
      "import type { Pool } from './database/types.js';",
    ],
    refuses: [
      "import { reviews } from './clients/reviews/client.js';",
      "import type { Reply } from 'hono-espalier/http';",
      "import type { Client } from 'a-package';",
    ],
  },
  {
    name: 'client.ts',
    rule: client,
    path: 'src/clients/price-list/client.ts',
    captures: { service: 'price-list' },
    body: 'export const priceList = () => ({});',
    accepts: [
      "import { answerSchema } from './schema.js';",
      "import { method } from 'hono-espalier/clients';",
      "import type { PriceList } from './types.js';",
      "import { createClient } from 'a-package';",
    ],
    refuses: [
      "import { reviews } from '#src/clients/reviews/client.js';",
      "import { orderOf } from '#src/shared/queries/orderOf.js';",
    ],
  },
  {
    name: 'client schema.ts',
    rule: clientSchema,
    path: 'src/clients/price-list/schema.ts',
    accepts: [
      "import { z } from 'zod';",
      "import type { JsonSchema } from 'hono-espalier/schema';",
    ],
    refuses: [
      "import { momentSchema } from '#src/shared/schemas/stored.js';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    name: 'client types.ts',
    rule: clientTypes,
    path: 'src/clients/price-list/types.ts',
    accepts: [
      "import type { answerSchema } from './schema.js';",
      "import type { ClientMethod } from 'hono-espalier/clients';",
    ],
    refuses: ["import type { Reviews } from '#src/clients/reviews/types.js';"],
  },
  {
    name: 'http app.ts',
    rule: httpApp,
    path: 'src/app.ts',
    body: 'export function api() {}',
    accepts: [
      "import { server } from 'hono-espalier/http';",
      "import { routes } from './routes.gen.js';",
      "import type { Dependencies } from './types.js';",
    ],
    refuses: [
      "import type { Db } from './database/types.js';",
      "import { connect } from 'hono-espalier/postgres';",
      "import { reviews } from './clients/reviews/client.js';",
    ],
  },
  {
    name: 'postgres app.ts',
    rule: pgApp,
    path: 'src/app.ts',
    body: 'export function api() {}',
    accepts: [
      "import { server } from 'hono-espalier/http';",
      "import { routes } from './routes.gen.js';",
      "import type { Db } from './database/types.js';",
      "import type { Dependencies } from './types.js';",
    ],
    refuses: [
      "import { connect } from 'hono-espalier/postgres';",
      "import { reviews } from './clients/reviews/client.js';",
      "import { route } from './routes/api/status/GET/route.js';",
      "import { createClient } from 'a-package';",
      "import { logger } from 'hono-espalier/programs';",
    ],
  },
  {
    name: 'http methods.ts',
    rule: httpMethods,
    path: 'src/methods.ts',
    accepts: [
      "import { methods } from 'hono-espalier/http';",
      "import type { Context } from './types.js';",
    ],
    refuses: [
      "import type { Db } from './database/types.js';",
      "import { z } from 'zod';",
    ],
  },
  {
    name: 'postgres methods.ts',
    rule: pgMethods,
    path: 'src/methods.ts',
    accepts: [
      "import { methods } from 'hono-espalier/http';",
      "import type { Context } from './types.js';",
      "import type { Db } from './database/types.js';",
      "import { orderOf } from '#src/shared/queries/orderOf.js';",
    ],
    refuses: [
      "import { connect } from 'hono-espalier/postgres';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.js';",
      "import type { Kysely } from 'kysely';",
      "import { z } from 'zod';",
    ],
  },
  {
    name: 'postgres shared function',
    rule: pgSharedFunction,
    path: 'src/shared/functions/summaryOf.ts',
    captures: { function: 'summaryOf' },
    body: 'export const summaryOf = 1;',
    accepts: [
      "import { reply } from 'hono-espalier/http';",
      "import { orderOf } from '#src/shared/queries/orderOf.js';",
      "import type { Context } from '#src/types.js';",
      "import type { Reviews } from '#src/clients/reviews/types.js';",
      "import { createHash } from 'node:crypto';",
    ],
    refuses: [
      "import { createClient } from 'a-package';",
      "import { connect } from 'hono-espalier/postgres';",
      "import { reviews } from '#src/clients/reviews/client.js';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.js';",
      "import { api } from '#src/app.js';",
    ],
  },
  {
    name: 'postgres shared query',
    rule: pgSharedQuery,
    path: 'src/shared/queries/orderOf.ts',
    captures: { query: 'orderOf' },
    body: 'export function orderOf() {}',
    accepts: [
      "import { arrayOf } from '#src/shared/sql/arrayOf.js';",
      "import type { Db } from '#src/database/types.js';",
    ],
    refuses: [
      "import { reply } from 'hono-espalier/http';",
      "import { cors } from 'hono/cors';",
      "import { createClient } from 'a-package';",
    ],
  },
  {
    name: 'postgres shared sql',
    rule: pgSharedSql,
    path: 'src/shared/sql/arrayOf.ts',
    captures: { function: 'arrayOf' },
    body: 'export const arrayOf = 1;',
    accepts: ["import { sql } from 'kysely';"],
    refuses: ["import type { OrderNumber } from '#src/database/types.js';"],
  },
  {
    name: 'shared schema',
    rule: sharedSchema,
    path: 'src/shared/schemas/orders.ts',
    accepts: [
      "import { wholeNumber } from 'hono-espalier/schema';",
      "import { momentSchema } from '#src/shared/schemas/stored.js';",
      "import type { JsonSchema } from 'hono-espalier/schema';",
    ],
    refuses: [
      "import { summaryOf } from '#src/shared/functions/summaryOf.js';",
      "import { gunzipSync } from 'node:zlib';",
    ],
  },
  {
    name: 'postgres stored.ts',
    rule: pgStored,
    path: 'src/shared/schemas/stored.ts',
    accepts: [
      "import { orderNumber } from '#src/database/domains.js';",
      "import type { OrderNumber } from '#src/database/types.js';",
      "import { gunzipSync } from 'node:zlib';",
    ],
    refuses: [
      "import { orderOf } from '#src/shared/queries/orderOf.js';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    name: 'postgres database/domains.ts',
    rule: pgDatabase,
    path: 'src/database/domains.ts',
    accepts: [
      "import type { DB } from './types.gen.js';",
      "import type { Db } from 'hono-espalier/postgres';",
    ],
    refuses: [
      "import { summaryOf } from '#src/shared/functions/summaryOf.js';",
      "import { connect } from 'hono-espalier/postgres';",
    ],
  },
];

for (const {
  name,
  rule,
  path,
  captures,
  body = '',
  accepts,
  refuses,
} of FOLDERS)
  test(`what ${name} may import`, async () => {
    const said = await saidOf(rule, path, [...accepts, body].join('\n'), {
      captures,
    });
    assert.deepEqual(said, []);
    for (const each of refuses)
      says(
        await saidOf(rule, path, `${each}\n${body}`, { captures }),
        /^(.+ is not imported here|Of .+ only types are imported here)\. [A-Z].+\.$/,
      );
  });

test('an endpoint and the database may import the packages of the project’s own scope, and of no other', async () => {
  const route = {
    captures: { segment },
    body: 'export const route = GET({});',
  };
  for (const { rule, path, captures, body = '' } of [
    { rule: httpRoute, path: `${ENDPOINT}/route.ts`, ...route },
    { rule: pgRoute, path: `${ENDPOINT}/route.ts`, ...route },
    { rule: pgQueries, path: `${ENDPOINT}/queries.ts`, captures: { segment } },
    { rule: pgDatabase, path: 'src/database/domains.ts' },
  ]) {
    const said = (from, name) =>
      saidOf(rule, path, `import { worth } from '${from}';\n${body}`, {
        captures,
        'package.json': JSON.stringify({ name }),
      });
    assert.deepEqual(await said('@acme/words', '@acme/api'), []);
    for (const [from, name] of [
      ['@other/words', '@acme/api'],
      ['@acme-other/words', '@acme/api'],
      ['@acme/words', 'api'],
      ['@acme/words', undefined],
    ])
      says(await said(from, name), /^@.+ is not imported here\. /);
  }
});

test('an import is found however it is written', async () => {
  const path = `${ENDPOINT}/queries.ts`;
  for (const each of [
    "import '#src/bin/serve.js';",
    "import * as all from '#src/bin/serve.js';",
    "import { type Options } from '#src/bin/serve.js';",
    "export { serve } from '#src/bin/serve.js';",
    "export * from '#src/bin/serve.js';",
    "export type Options = import('#src/bin/serve.js').Options;",
    "export const serve = () => import('#src/bin/serve.js');",
    "import { serve } from '#src/shared/../bin/serve.js';",
  ])
    says(await saidOf(pgQueries, path, each), /^src\/bin\/serve\.ts is not/);
  says(
    await saidOf(pgQueries, path, 'export const any = (path) => import(path);'),
    /a path worked out is not imported here/,
  );
});
