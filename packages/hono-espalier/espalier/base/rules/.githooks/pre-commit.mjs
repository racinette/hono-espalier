export const description = 'refuses a commit that does not pass `check`';
export const optional = true;
export const frozen = true;
export const guidance = `
Git runs it once \`hooks\` has been run in the clone.
`;

export async function lint({ read, emit }) {
  const runs = (await read())
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'));
  if (
    !runs.some((line) => /(^|[($;&|])\s*(?:npm|pnpm) run check\b/.test(line.trim()))
  )
    emit({
      code: 'hook-checks',
      message:
        'It runs `npm run check` (or `pnpm run check`), and refuses the commit where that fails.',
    });
}
