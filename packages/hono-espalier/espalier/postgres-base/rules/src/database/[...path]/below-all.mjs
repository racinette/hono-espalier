import {
  ownPackages,
  requireImports,
} from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description = 'the database types sit below everything else';
export const guidance = `
Files under \`src/database/\` import only each other and types of \`hono-espalier/postgres\`
and of \`kysely\`, and the project's own packages, such as the one that has its schema and exports \`DB\`: those
of the npm scope in the \`name\` of \`package.json\`.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/database/*'],
      packages: await ownPackages(ctx),
      packageTypes: ['hono-espalier/postgres', 'kysely'],
    },
    'The database sits below everything else in src/.',
  );
}
