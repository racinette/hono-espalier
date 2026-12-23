import { createTemplate } from 'espalier';
import {
  declarationOf,
  requireOneExport,
} from '../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../analysis/source.mjs';

export const description =
  'a middleware: what a request goes through before its endpoint, and its answer after';
export const guidance = `
One export, named as the file is and declared with \`middleware\` of \`hono-espalier/http\`: the statuses it answers with
by itself, each with its schema, and \`run\`, which is given the context, the request as it arrived and \`next\`.

It answers by itself, and the request goes no further, or lets it on with \`next\`, whose answer it gives back,
as it is or with other headers. By default no body or parameter is read by a schema before \`next\`.
With \`decoded: true\`, the server reads the path and query parameters by the endpoint's schemas first.
What nothing after it is to have of the context it names in \`removes\`.

One that checks who asks says how a caller tells it in \`security\`, which the API's description then has.
Its own test, \`test/unit/middlewares/\`, calls \`run\` with a context, \`arrived({ headers })\` (or \`decoded({ params, query })\`)
and a \`next\` of the test's: what it lets on and with what, and each status it answers.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const { middleware } = ctx.captures;
  const made = requireOneExport(ctx, file, middleware);
  if (made && declarationOf(made)?.by !== 'middleware')
    ctx.emit({
      code: 'middleware',
      message: `It is declared with middleware of hono-espalier/http: export const ${middleware} = middleware({ answers, run }).`,
    });
}

export const template = createTemplate(
  ({
    captures: { middleware },
  }) => `import { middleware } from 'hono-espalier/http';
import type { Next } from 'hono-espalier/http';
import type { Context } from '#src/types.js';

/** TODO: what it lets on, and what it answers whoever it does not. */
export const ${middleware} = middleware({
  answers: {},
  run: (_: Context, __, next: Next) => next(),
});
`,
);
