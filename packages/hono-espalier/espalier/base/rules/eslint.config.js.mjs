export const description = "ESLint's rules: types and the language";
export const frozen = true;
export const guidance = `
Export \`defineEslintConfig({ tsconfigRootDir: import.meta.dirname })\` from \`hono-espalier/eslint\` alone
(with \`postgres: true\` where Kysely is used). What belongs where, and what may import what, is the espalier's.
`;

export async function lint({ read, emit }) {
  const text = await read();
  if (
    !/from ['"]hono-espalier\/eslint['"]/.test(text) ||
    !/export default defineEslintConfig\(/.test(text)
  )
    emit({
      code: 'eslint-preset',
      message:
        'Export defineEslintConfig({ tsconfigRootDir: import.meta.dirname }) from hono-espalier/eslint.',
    });
}
