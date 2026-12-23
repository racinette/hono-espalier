import { requireImports } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/**'],
      types: ['src/types.ts', 'src/clients/*/types.ts'],
      packages: ['node', 'zod', 'hono-espalier/http', 'hono-espalier/schema'],
    },
    'What is shared is of the library and what else is shared.',
  );
}
