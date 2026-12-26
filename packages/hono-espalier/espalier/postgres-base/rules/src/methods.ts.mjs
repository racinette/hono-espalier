import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/**', 'src/middlewares/*'],
      types: ['src/database/types.ts', 'src/types.ts'],
      packages: ['hono-espalier/http'],
    },
    'The methods are of the library, the middlewares and the context, and know no endpoint.',
  );
}
