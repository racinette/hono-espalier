import { requireImports } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [
        'src/shared/schemas/*',
        'src/shared/functions/*',
        'src/database/domains.ts',
      ],
      types: ['src/database/types.ts'],
      packages: ['zod', 'node'],
      packageTypes: ['hono-espalier/schema', 'hono-espalier/http'],
    },
    'Converting a value needs no more than the functions that do.',
  );
}
