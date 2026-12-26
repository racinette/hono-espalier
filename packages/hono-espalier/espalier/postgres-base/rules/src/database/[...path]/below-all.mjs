import { requireImports } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'the database types sit below everything else';
export const guidance = `
Files under \`src/database/\` import only each other and types of \`hono-espalier/postgres\` (plus any schema package that exports \`DB\`).
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/database/*'],
      packages: [],
      packageTypes: ['hono-espalier/postgres', 'kysely'],
    },
    'The database sits below everything else in src/.',
  );
}
