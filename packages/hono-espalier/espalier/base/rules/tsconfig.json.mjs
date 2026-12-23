export const description = "TypeScript's settings";
export const frozen = true;
export const guidance = `
Extends \`hono-espalier/tsconfig.json\` and maps \`#src/*\` to \`./src/*\`.
`;

export async function lint({ read, emit }) {
  const { extends: base, compilerOptions = {} } = JSON.parse(await read());
  if (base !== 'hono-espalier/tsconfig.json')
    emit({
      code: 'tsconfig-preset',
      message: 'tsconfig.json extends "hono-espalier/tsconfig.json".',
    });
  const paths = compilerOptions.paths?.['#src/*'];
  if (JSON.stringify(paths) !== '["./src/*"]')
    emit({
      code: 'tsconfig-paths',
      message: 'tsconfig.json maps "#src/*" to ["./src/*"].',
    });
}
