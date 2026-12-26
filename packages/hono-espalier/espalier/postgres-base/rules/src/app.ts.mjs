import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/routes.gen.ts', 'src/shared/**'],
      types: ['src/database/types.ts', 'src/types.ts'],
      packages: ['zod', '@hono', 'hono-espalier/http'],
    },
    'The API is the routes, the library and the database.',
  );
}
