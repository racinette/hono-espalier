import { createTemplate } from 'espalier';
import { requireImports } from '../../../../../../analysis/checks.mjs';
import {
  bare,
  calledIn,
  exportsOf,
  nodesIn,
  report,
  setIn,
  sourceOf,
  ts,
} from '../../../../../../analysis/source.mjs';

export const description = 'what it reads of a request, and what it answers';
export const guidance = `
The zod schemas of the endpoint, the one definition of each: what it is written as, and what it is written from.
Their names are the same in every endpoint: \`paramsSchema\`, \`querySchema\`, \`bodySchema\` and \`answerSchema\`, the
answer where it went well. An error only this endpoint has is here too, named by its code:
\`orderSentSchema = errorNamed('orderSent', ...)\`; one of several, as \`z.discriminatedUnion('error', [...])\` of them,
is named for what they are together.

Beside them is what a client needs of this endpoint alone, and imports with them. What another endpoint needs too is
in \`shared/\`. A client imports this file as \`build:wire\` writes it, \`dist/wire/\`, where each
\`.wire.ts\` stands in the place of the file it is beside and \`hono-espalier/schema\` is rewritten to \`hono-espalier/wire\`.

A query is of \`z.strictObject\` too, and what a parameter is where it is left out is said here, by
\`.default(...)\`. A number is a \`wholeNumber({ min, max })\` of \`hono-espalier/schema\`. The parameters of the path are named as its folders are:
\`paramsSchema\` of \`orders/[order]/GET/\` is \`z.object({ order: ... })\`.

A body is of \`z.strictObject\`, which refuses a field it does not know, and so is each object in it.
One of a PATCH is \`.partial()\`, and refuses to change nothing.

A body that is no JSON is declared with \`streamed({ types, mostBytes })\`, a streaming answer with
\`streaming([...])\`, and server-sent events with \`events(eventSchema)\`, all from \`hono-espalier/schema\`.

It imports zod, \`hono-espalier/schema\`, and \`src/shared/schemas/*\` alone.
`;

const NAMES = ['paramsSchema', 'querySchema', 'bodySchema', 'answerSchema'];

const codesIn = (init) =>
  nodesIn(init).flatMap((node) =>
    ts.isCallExpression(node) &&
    node.expression.getText() === 'errorNamed' &&
    node.arguments[0] &&
    ts.isStringLiteral(node.arguments[0])
      ? [node.arguments[0].text]
      : [],
  );

const SHARED = 'src/shared/schemas/';

async function objectsOf(ctx, schema, known = new Set()) {
  const file = schema.getSourceFile();
  const found = [];
  const unread = nodesIn(schema)
    .filter((node) => calledIn(node).by === 'cursorOf')
    .flatMap(nodesIn);
  for (const node of nodesIn(schema)) {
    if (unread.includes(node)) continue;
    const { on, method } = calledIn(node);
    if (
      on?.getText() === 'z' &&
      /^(object|strictObject|looseObject)$/.test(method)
    )
      found.push({ node, kind: method, local: file.fileName === ctx.path });
    const isName =
      ts.isIdentifier(node) &&
      !(
        ts.isPropertyAccessExpression(node.parent) && node.parent.name === node
      ) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node);
    if (!isName || known.has(`${file.fileName} ${node.text}`)) continue;
    known.add(`${file.fileName} ${node.text}`);
    const init = await setIn(ctx, file, node.text, SHARED);
    if (init) found.push(...(await objectsOf(ctx, init, known)));
  }
  return found;
}

function saysOfOthers(object) {
  for (let node = object; ; node = node.parent.parent) {
    const { parent } = node;
    if (
      !ts.isPropertyAccessExpression(parent) ||
      !ts.isCallExpression(parent.parent)
    )
      return false;
    if (parent.name.text === 'catchall') return true;
  }
}

async function fieldsOf(ctx, schema) {
  const node = bare(schema);
  const { on, method, given } = calledIn(node);
  if (
    on?.getText() === 'z' &&
    /^(object|strictObject|looseObject)$/.test(method)
  ) {
    const [fields] = given;
    if (!fields || !ts.isObjectLiteralExpression(fields)) return undefined;
    if (!fields.properties.every((each) => each.name)) return undefined;
    return fields.properties.map((each) => each.name.getText());
  }
  if (/^(describe|readonly|meta)$/.test(method)) return fieldsOf(ctx, on);
  if (!ts.isIdentifier(node)) return undefined;
  const init = await setIn(ctx, node.getSourceFile(), node.text, SHARED);
  return init && fieldsOf(ctx, init);
}

async function requireRead(ctx, file) {
  const exported = exportsOf(file);
  const at = (name) => exported.find((each) => each.name === name);

  const inPath = paramsOf(ctx.captures);
  const params = at('paramsSchema');
  const init = params && (await setIn(ctx, file, 'paramsSchema', SHARED));
  const read = params ? init && (await fieldsOf(ctx, init)) : [];
  const said = (names) => names.join(', ') || 'none';
  if (!read)
    report(
      ctx,
      params.node,
      'params-name',
      'paramsSchema is written as z.object({ ... }), with a field for each parameter of the path.',
    );
  else if (read.toSorted().join() !== inPath.toSorted().join())
    report(
      ctx,
      params?.node ?? file,
      'params-name',
      `The path has the parameters ${said(inPath)}, and paramsSchema reads ${said(read)}: name them alike.`,
    );

  for (const [name, lost] of [
    ['querySchema', 'parameter'],
    ['bodySchema', 'field'],
  ]) {
    const whole = at(name) && (await setIn(ctx, file, name, SHARED));
    if (!whole) continue;
    for (const { node, kind, local } of await objectsOf(ctx, whole))
      if (kind === 'object' && !saysOfOthers(node))
        report(
          ctx,
          local ? node : at(name).node,
          'strict',
          `${name} drops a ${lost} it does not know, so a misspelt one is lost: make ${
            local
              ? 'this object'
              : `the object of ${node.getSourceFile().fileName}`
          } with z.strictObject.`,
        );
  }
}

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireImports(
    ctx,
    file,
    {
      values: ['src/shared/schemas/*'],
      packages: ['zod', 'hono-espalier/schema'],
    },
    'A schema is of zod, hono-espalier/schema, and other schemas alone, and of nothing of how an answer is read.',
  );
  for (const { name, node, init, value } of exportsOf(file)) {
    if (!value || NAMES.includes(name)) continue;
    const codes = new Set(init ? codesIn(init) : []);
    const [code] = codes;
    if (codes.size === 1 && name !== `${code}Schema`)
      report(
        ctx,
        node,
        'endpoint-schema',
        `${name} is the error ${code}: name it ${code}Schema.`,
      );
  }
  await requireRead(ctx, file);
}

export const methodOf = ({ segment }) => segment.at(-1);
export const paramsOf = ({ segment }) =>
  segment
    .filter((step) => step.startsWith('['))
    .map((step) => step.slice(1, -1));

export const template = createTemplate(({ captures }) => {
  const method = methodOf(captures);
  const params = paramsOf(captures);
  const ofUrl = params.length > 0 || method === 'DELETE';
  const answers = method !== 'DELETE';
  const forms = [answers && 'JsonSchema', ofUrl && 'UrlSchema'].filter(Boolean);
  const parts = [
    `import type { ${forms.join(', ')} } from 'hono-espalier/schema';
import { z } from 'zod';
`,
  ];
  if (ofUrl)
    parts.push(`export const paramsSchema = z
  .object({
${params
  .map(
    (
      name,
    ) => `    // TODO: its form, or a codec of src/shared/schemas/stored.ts.
    ${name}: z.string().describe('TODO: what it names.'),`,
  )
  .join('\n')}
  })
  .describe('TODO: which one it is.') satisfies UrlSchema;
`);
  if (['POST', 'PUT', 'PATCH'].includes(method))
    parts.push(`export const bodySchema = z
  .strictObject({
    // TODO: its members, each with bounds and a description.
  })
  .describe('TODO: what it takes.') satisfies JsonSchema;
`);
  if (answers)
    parts.push(`export const answerSchema = z
  .object({
    // TODO: its members, each with a description.
  })
  .readonly()
  .describe('TODO: what it answers.') satisfies JsonSchema;
`);
  return parts.join('\n');
});
