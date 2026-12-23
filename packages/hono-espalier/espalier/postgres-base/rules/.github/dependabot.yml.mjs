export const guidance = `
\`@electric-sql/pglite\` is left out under \`ignore\`, as it changes together with the PostgreSQL of \`compose.yaml\`.
`;

export async function lint({ read, emit }) {
  const text = await read();
  if (!/^\s+- dependency-name: '@electric-sql\/pglite'$/m.test(text))
    emit({
      code: 'updates-pglite',
      message:
        "It leaves @electric-sql/pglite alone, under `ignore`: that changes together with the image of compose.yaml, which no pull request of Dependabot's does.",
    });
}
