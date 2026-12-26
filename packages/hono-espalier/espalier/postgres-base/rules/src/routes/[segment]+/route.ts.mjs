import { createTemplate } from 'espalier';
import {
  ownPackages,
  requireImports,
} from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';
import {
  methodOf,
  paramsOf,
} from '../../../../../base/rules/src/routes/[segment]+/schema.ts.mjs';

export const guidance = `
It asks the database with \`queries.ts\`, and other services by their clients in the context. A handler is in no
transaction unless a middleware holds one; open one around statements that belong together with
\`db.transaction().execute((tx) => ...)\`, and use \`tx\` alone inside it. Reads that must agree use
\`.setIsolationLevel('repeatable read').setAccessMode('read only')\`.

It imports its own files, \`hono-espalier/http\`, \`hono-espalier/postgres\`, \`shared/\`, and the domains:
what it asks of PostgreSQL belongs in \`queries.ts\`. A package of the project's own is one of the npm scope in
the \`name\` of \`package.json\`, \`@acme/words\` for \`@acme/api\`, and it may import those too.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [
        './schema.js',
        './queries.js',
        'src/shared/functions/*',
        'src/methods.ts',
        'src/shared/queries/*',
        'src/shared/schemas/*',
        'src/database/domains.ts',
      ],
      packages: [
        'hono-espalier/http',
        'hono-espalier/postgres',
        ...(await ownPackages(ctx)),
      ],
      packageTypes: ['hono-espalier/schema'],
    },
    'A route is of its own files, the library and what is shared, and the project’s own packages. What it asks is in its queries.ts.',
  );
}

export const template = createTemplate(({ captures }) => {
  const method = methodOf(captures);
  const deletes = method === 'DELETE';
  const params = deletes || paramsOf(captures).length > 0;
  const body = ['POST', 'PUT', 'PATCH'].includes(method);
  const schemas = [
    !deletes && 'answerSchema',
    body && 'bodySchema',
    params && 'paramsSchema',
  ].filter(Boolean);
  return `import { reply } from 'hono-espalier/http';
import { ${method} } from '#src/methods.js';
import { TODO } from './queries.js';
import { ${schemas.join(', ')} } from './schema.js';

export const route = ${method}({
  summary: 'TODO: what it is for, in a line',
  description: 'TODO: what it holds or does, and what is left out.',
${params ? '  params: paramsSchema,\n' : ''}${body ? '  body: bodySchema,\n' : ''}  answers: { ${deletes ? '204: null' : '200: answerSchema'} },
  handle: async ({ db }) => ${
    deletes
      ? `{
    await TODO(db);
    return reply(204, null);
  }`
      : 'reply(200, { TODO: await TODO(db) })'
  },
});
`;
});
