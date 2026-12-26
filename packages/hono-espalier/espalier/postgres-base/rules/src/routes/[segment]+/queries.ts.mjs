import { createTemplate } from 'espalier';
import {
  ownPackages,
  requireImports,
} from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const description = 'what it asks of the database, where it does';
export const optional = true;
export const guidance = `
Functions that are given the connection and read or write it, with Kysely's builder. A query names its
columns as the answer does where that is natural, and gives back the row or undefined. They know nothing of
HTTP.

Each is given a \`Db\`: the pool or a transaction alike, which is the handler's to open, or that of a middleware
it is behind. One that asks several statements that belong together says
so, and calls what it is given \`tx\`.

What a write meets is what the write itself says, and no read before it: between the two another request may
write. \`insertInto(...).onConflict((on) => on.doNothing()).returning(...)\` gives back no row where there is
one already, and an update or a delete none where there was none.

They import Kysely, \`hono-espalier/postgres\`, \`shared/\`, the domains, and the types of the endpoint and \`database/\`, and
the project's own packages: those of the npm scope in the \`name\` of \`package.json\`.

A query is private to its endpoint until a second one needs it; then it moves to \`shared/queries/\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/**', 'src/database/domains.ts'],
      types: ['./types.js', 'src/database/types.ts'],
      packages: [
        'kysely',
        'hono-espalier/postgres',
        ...(await ownPackages(ctx)),
      ],
      packageTypes: ['hono-espalier/http', 'hono-espalier/schema'],
    },
    'A query is of the database, what is shared, the project’s own packages, and the types of its endpoint.',
  );
}

export const template = createTemplate(
  () => `import type { Db } from '#src/database/types.js';

// TODO: what it asks. A name that says what comes back, such as itemsOf(db, order), or what is done.
export const TODO = (db: Db) => db.selectFrom('TODO');
`,
);
