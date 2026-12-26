import { requireOneExport } from '../../../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../../../analysis/source.mjs';

export const description = 'a function or a value, by its name';
export const guidance = `
One export, named as the file is: \`summaryOf\`, \`noSuchOrder\`.
`;

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  requireOneExport(ctx, file, ctx.captures.function);
}
