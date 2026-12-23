import {
  requireCounterpart,
  requireImports,
} from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const description =
  'what the schemas of a subject are to a client, which has the JSON';
export const guidance = `
\`build:wire\` writes \`dist/wire/\`, what a client imports of the API, and builds this there in the place
of the file of the same subject, \`stored.wire.ts\` for \`stored.ts\`: the JSON, where that file has codecs whose
other side is the server's, a \`Date\`, a \`bigint\` or what Node has. So a client has no codec of
what it cannot hold, nor Node it needs.

It exports the same values as that file, each the JSON of the one of its name, which is made of it:
\`z.codec(wire.momentSchema, z.date(), { ... })\`, of \`import * as wire from './stored.wire.js'\`. It imports zod,
\`hono-espalier/schema\`, and other schemas alone.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/schemas/*'],
      packages: ['zod', 'hono-espalier/schema'],
    },
    'What a client is given is of zod, hono-espalier/schema, and other schemas alone: it has no database, and maybe no Node.',
  );
  await requireCounterpart(ctx);
}
