import { requireImports } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [
        './schema.js',
        'src/shared/functions/*',
        'src/methods.ts',
        'src/shared/schemas/*',
      ],
      packages: ['hono-espalier/http'],
      packageTypes: ['hono-espalier/schema'],
    },
    'A route is of its own files, the library and what is shared.',
  );
}
