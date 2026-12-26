import { requireImports } from '../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: ['src/shared/**'],
      types: ['src/types.ts', 'src/clients/*/types.ts'],
      packages: ['hono-espalier/http'],
      packageTypes: ['hono-espalier/schema'],
    },
    'A middleware is of the library and what is shared: what it asks, it asks by the context.',
  );
}
