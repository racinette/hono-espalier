import { createTemplate } from 'espalier';
import {
  declarationOf,
  requireOneExport,
} from '../../../../../../analysis/checks.mjs';
import {
  bare,
  exportsOf,
  importsOf,
  report,
  sourceOf,
  ts,
} from '../../../../../../analysis/source.mjs';
import { methodOf, paramsOf } from './schema.ts.mjs';

export const description = 'what it is, and how it is answered';
export const guidance = `
\`export const route = GET({ ... })\`, with the function of its folder's name. It has the summary and the
description, the schemas of its parameters, its query and its body, every status it answers with, and
\`handle\`, which is given the context and what was read of the request, and gives back
\`reply(status, body, headers)\`.

What it reads a request by is its own \`schema.ts\`, under the names every endpoint has: \`params: paramsSchema\`,
\`query: querySchema\` and \`body: bodySchema\`, each where the schema is there, and nothing else.

Its path's folders are named as a URL is written, in lower case with dashes, and a parameter as a variable is:
\`[order]\`.
`;

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

async function requireOwnSchemas(ctx, file, route) {
  const [said] = (route.init && bare(route.init).arguments) ?? [];
  if (!said || !ts.isObjectLiteralExpression(said)) return;
  const beside = ctx.path.replace(/route\.ts$/, 'schema.ts');
  const text = await ctx.read(beside).catch(() => undefined);
  const exported =
    text === undefined ? [] : exportsOf(await sourceOf(ctx, beside));
  const own = importsOf(file)
    .filter(({ path, node }) => path === beside && ts.isImportDeclaration(node))
    .flatMap(({ node }) => [
      ...(node.importClause?.namedBindings?.elements ?? []),
    ])
    .filter((each) => !each.propertyName)
    .map((each) => each.name.text);
  for (const part of ['params', 'query', 'body']) {
    const name = `${part}Schema`;
    const given = said.properties.find((each) => each.name?.getText() === part);
    const value = given && ts.isPropertyAssignment(given) && given.initializer;
    if (given && !(value && value.getText() === name && own.includes(name)))
      report(
        ctx,
        given,
        'own-schema',
        `What it reads its ${part} by is ${name} of its schema.ts: write \`${part}: ${name}\`.`,
      );
    else if (!given && exported.some((each) => each.name === name))
      report(
        ctx,
        said,
        'own-schema',
        `Its schema.ts has ${name}, and the route does not read by it: write \`${part}: ${name}\`.`,
      );
  }
}

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const route = requireOneExport(ctx, file, 'route');
  if (route) await requireOwnSchemas(ctx, file, route);
  if (route && !METHODS.includes(declarationOf(route)?.by))
    ctx.emit({
      code: 'endpoint',
      message:
        'A route is declared as GET({ ... }), with another method of src/methods.ts, or with one of a set it has for what is behind other middlewares, open.GET({ ... }).',
    });
  const path = ctx.captures.segment.slice(0, -1);
  if (!METHODS.includes(methodOf(ctx.captures)))
    ctx.emit({
      code: 'method',
      message: `An endpoint is in the folder of its method, GET, POST, PUT, PATCH or DELETE, and ${methodOf(ctx.captures)} is none: put it in one below.`,
    });
  for (const step of path)
    if (!/^([a-z][a-z0-9]*(-[a-z0-9]+)*|\[[a-z][A-Za-z0-9]*\])$/.test(step))
      ctx.emit({
        code: 'url-name',
        message: `${step} is a part of the URL: write it as to-send, or as a parameter, [order].`,
      });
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
import { ${schemas.join(', ')} } from './schema.js';

export const route = ${method}({
  summary: 'TODO: what it is for, in a line',
  description: 'TODO: what it holds or does, and what is left out.',
${params ? '  params: paramsSchema,\n' : ''}${body ? '  body: bodySchema,\n' : ''}  answers: { ${deletes ? '204: null' : '200: answerSchema'} },
  handle: async () => ${deletes ? 'reply(204, null)' : 'reply(200, { TODO: true })'},
});
`;
});
