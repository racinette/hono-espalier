export const description = 'what proposes newer versions of the packages';
export const optional = true;
export const guidance = `
Every version of \`package.json\` is exact, so none changes by itself: Dependabot proposes the newer ones each
week, those that break nothing by their number in one pull request, which \`verify\` then judges.
`;

export async function lint({ read, emit }) {
  const text = await read();
  for (const ecosystem of ['npm', 'github-actions'])
    if (!new RegExp(`^\\s+- package-ecosystem: ${ecosystem}$`, 'm').test(text))
      emit({
        code: 'updates',
        message: `It proposes newer versions of what ${ecosystem} has: \`- package-ecosystem: ${ecosystem}\`.`,
      });
}
