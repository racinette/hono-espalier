import { requireOneExport } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export const description = 'the API, composed';
export const guidance = `
The routes and \`hono-espalier/http\` put together, with what is this API's own: its description, and
the answers the server makes by itself: to parameters or a body that do not read, to a body too large or of
another type, to a path or a method there is none of, and to something thrown. What every endpoint of a method
has before it is handled is in \`methods.ts\`.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, 'api');
}
