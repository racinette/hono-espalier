import {
  ownPackages,
  requireImports,
} from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const guidance = `
It imports its own files, \`hono-espalier/http\`, \`shared/\`, and the project's own packages: those of the npm
scope in the \`name\` of \`package.json\`, \`@acme/words\` for \`@acme/api\`.
`;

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
      packages: ['hono-espalier/http', ...(await ownPackages(ctx))],
      packageTypes: ['hono-espalier/schema'],
    },
    'A route is of its own files, the library, what is shared, and the project’s own packages.',
  );
}
