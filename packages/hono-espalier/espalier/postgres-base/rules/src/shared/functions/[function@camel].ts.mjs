import { requireImports } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/**', 'src/database/domains.ts'],
      types: ['src/database/*', 'src/types.ts', 'src/clients/*/types.ts'],
      packages: ['node', 'zod', 'hono-espalier/http', 'hono-espalier/schema'],
      packageTypes: ['hono-espalier/postgres'],
    },
    'What is shared is of the library, the domains and what else is shared.',
  );
}
