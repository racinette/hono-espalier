import { requireImports } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const instanceOf = null;
export const description = 'the shape of every error, and the common ones';
export const guidance = `
\`errorNamed(code, description)\` makes an error's schema, and the common ones (\`badRequestSchema\`,
\`notFoundSchema\`, \`otherMethodSchema\`, \`tooLargeSchema\`, \`otherTypeSchema\`, \`internalSchema\`) live here.
`;

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [],
      packages: ['zod'],
      packageTypes: ['hono-espalier/schema', 'hono-espalier/http'],
    },
    'Error schemas are of zod alone.',
  );
}
