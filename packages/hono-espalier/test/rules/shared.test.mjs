/** What is shared: one thing to a file, by its name, and two users for each. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as ofEndpoints from '../../espalier/base/rules/src/shared/[...path]/used-twice.mjs';
import * as ofQueries from '../../espalier/postgres-base/rules/src/shared/queries/[...path]/used-twice.mjs';
import * as sharedWire from '../../espalier/base/rules/src/shared/schemas/[subject@camel].wire.ts.mjs';
import * as sharedFunction from '../../espalier/base/rules/src/shared/functions/[function@camel].ts.mjs';
import * as sharedQuery from '../../espalier/postgres-base/rules/src/shared/queries/[query@camel].ts.mjs';
import * as sharedSql from '../../espalier/postgres-base/rules/src/shared/sql/[function@camel].ts.mjs';
import { saidOf, saidOfAll, says } from './rules.mjs';

test('a file exports one value, named as it is, and types', async () => {
  for (const [rule, folder, captures] of [
    [sharedFunction, 'shared/functions', { function: 'orderOf' }],
    [sharedQuery, 'shared/queries', { query: 'orderOf' }],
    [sharedSql, 'shared/sql', { function: 'orderOf' }],
  ]) {
    const said = (text) =>
      saidOf(rule, `src/${folder}/orderOf.ts`, text, { captures });
    const own = 'export function orderOf() {}\nexport type Order = string;';
    assert.deepEqual(await said(own), []);
    says(
      await said(`${own}\nexport const MOST = 1;`),
      /^This file exports orderOf and types: MOST goes in a file of its own/,
    );
    assert.equal((await said('export default () => 1;')).length, 2);
  }
});

const used = (...paths) =>
  paths.map((path) => `import '#src/${path}';`).join('\n');

test('what endpoints share has two users, of which an endpoint is one', async () => {
  const query = 'src/shared/queries/orderOf.ts';
  const tree = {
    [query]: used('shared/functions/summaryOf.ts'),
    'src/shared/functions/summaryOf.ts': '',
    'src/shared/schemas/errors.ts': '',
    'src/shared/schemas/stored.ts': '',
    'src/routes/api/a/GET/route.ts': used('shared/queries/orderOf.ts'),
    'src/routes/api/a/GET/queries.ts': used('shared/queries/orderOf.ts'),
    'src/routes/api/a/POST/queries.ts': used('shared/queries/orderOf.ts'),
  };
  const baseShared = Object.keys(tree).filter(
    (path) => path.includes('/shared/') && !path.includes('/queries/'),
  );
  assert.deepEqual(await saidOfAll(ofEndpoints, tree, baseShared), []);
  assert.deepEqual(await saidOfAll(ofQueries, tree, [query]), []);
  tree['src/routes/api/a/POST/queries.ts'] = '';
  says(
    await saidOfAll(ofEndpoints, tree, baseShared),
    /functions\/summaryOf\.ts: Only src\/routes\/api\/a\/GET uses it/,
  );
  says(
    await saidOfAll(ofQueries, tree, [query]),
    /queries\/orderOf\.ts: Only src\/routes\/api\/a\/GET uses it/,
  );
  tree['src/app.ts'] = used('shared/functions/summaryOf.ts');
  assert.deepEqual(await saidOfAll(ofEndpoints, tree, baseShared), []);
  says(
    await saidOfAll(ofQueries, { [query]: '' }, [query]),
    /orderOf\.ts: Nothing uses it: take it out\.$/,
  );
  const wire = 'src/shared/schemas/orders.wire.ts';
  assert.deepEqual(await saidOfAll(ofEndpoints, { [wire]: '' }, [wire]), []);
});

test('a .wire.ts exports what the file it stands for does, of zod and schemas alone', async () => {
  const path = 'src/shared/schemas/orders.wire.ts';
  const server =
    "import { gzipSync } from 'node:zlib';\nimport * as wire from './orders.wire.js';\nexport const orderSchema = z.codec(wire.orderSchema, z.date(), {});\nexport type Order = string;";
  const said = (text, others = { 'src/shared/schemas/orders.ts': server }) =>
    saidOf(sharedWire, path, text, {
      captures: { subject: 'orders' },
      ...others,
    });
  const own =
    "import { z } from 'zod';\nimport type { JsonSchema } from 'hono-espalier/schema';\nimport { idSchema } from '#src/shared/schemas/stored.js';\nexport const orderSchema = z.iso.datetime() satisfies JsonSchema;";
  assert.deepEqual(await said(own), []);
  says(
    await said(`${own}\nexport const lineSchema = idSchema;`),
    /^src\/shared\/schemas\/orders\.ts exports no lineSchema: /,
  );
  says(
    await said("import { z } from 'zod';"),
    /^src\/shared\/schemas\/orders\.ts exports orderSchema, and this does not/,
  );
  says(
    await said(own, {}),
    /^There is no src\/shared\/schemas\/orders\.ts for this to stand in the place of\.$/,
  );
  for (const taken of [
    "import { gzipSync } from 'node:zlib';",
    "import { domainOf } from '#src/database/domains.js';",
    "import { summaryOf } from '#src/shared/functions/summaryOf.js';",
  ])
    says(
      await said(`${taken}\n${own}`),
      /is not imported here\. What a client is given is of zod, hono-espalier\/schema, and other schemas alone/,
    );
  says(
    await said(
      `import { idSchema as id } from '#src/shared/schemas/stored.wire.js';\n${own}`,
    ),
    /^Import src\/shared\/schemas\/stored\.ts, which is src\/shared\/schemas\/stored\.wire\.ts where this is built\.$/,
  );
});
