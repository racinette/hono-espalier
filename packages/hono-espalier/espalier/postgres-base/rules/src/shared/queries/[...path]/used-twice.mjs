import { dirname } from 'node:path/posix';
import { usersOf } from '../../../../../../../analysis/checks.mjs';

export const aggregate = true;
export const targets = ['*.ts'];
export const description = 'what is shared in queries/ has two users';
export const guidance = `
Every file of \`shared/queries/\` has two users or more outside \`shared/\`. With one user it belongs in that
endpoint's own \`queries.ts\`. With none it goes.
`;

const userOf = (path) =>
  path.startsWith('src/routes/') ? dirname(path) : path;

export async function lint(ctx) {
  const users = await usersOf(ctx, 'src/shared/', userOf);
  for (const { path } of ctx.matches) {
    const [only, ...others] = users(path);
    if (others.length > 0) continue;
    ctx.emit({
      path,
      code: 'shared-use',
      message: only
        ? `Only ${only} uses it: it belongs there until something else does.`
        : 'Nothing uses it: take it out.',
    });
  }
}
