export const description = 'the commands and the dependencies';
export const guidance = `
Every script that checks or tests is part of \`verify\`: what says whether something generated is still what
it is generated from, the structure, the types, ESLint and the tests. What needs no external service is in
\`check\`, which the commit hook runs. A script that ends in \`:check\` is the one it is named for with \`--check\`,
for \`--write\` where it has that, which writes nothing and fails where the committed file is another.
\`build\` writes \`dist/\`, the JavaScript of \`src/\` that the image runs; everything else runs \`src/\` itself, by \`tsx\`.
\`build:wire\` writes \`dist/wire/\`, what a client imports of the API, by \`hono-espalier build-wire\`.
\`lint\` is \`hono-espalier lint\`. Every version is exact (or \`workspace:*\` for linked workspace packages), so what is
checked here is what runs elsewhere; the generated \`AGENTS.md\` files depend on that of \`espalier\`.
`;

// What a script runs, the scripts it runs through among them (npm run or pnpm run).
const runs = (scripts, name) =>
  (scripts[name] ?? '')
    .split(' && ')
    .map((command) => /^(?:npm|pnpm) run (.+)$/.exec(command.trim())?.[1])
    .filter((inner) => inner !== undefined)
    .flatMap((inner) => [inner, ...runs(scripts, inner)]);

const CHECKS = /^(lint|typecheck|test)(:|$)|:check$/;
// Integration tests ask external services.
const OF_SERVICES = ['test:integration'];

export async function lint({ read, emit }) {
  const { scripts = {}, imports, dependencies, devDependencies } = JSON.parse(
    await read(),
  );
  const verified = runs(scripts, 'verify');
  const checked = runs(scripts, 'check');
  for (const name of Object.keys(scripts).filter((each) => CHECKS.test(each)))
    if (!verified.includes(name))
      emit({ code: 'unverified', message: `verify does not run ${name}.` });
    else if (!checked.includes(name) && !OF_SERVICES.includes(name))
      emit({
        code: 'unchecked',
        message: `check does not run ${name}, so a commit that breaks it goes through.`,
      });
  for (const [name, command] of Object.entries(scripts)) {
    const [, writes] = /^(.+):check$/.exec(name) ?? [];
    const written = scripts[writes] ?? '';
    const checking = written.includes(' --write')
      ? written.replace(' --write', ' --check')
      : `${written} --check`;
    if (writes !== undefined && command !== checking)
      emit({
        code: 'check-of',
        message: `${name} is what ${writes} runs, with --check, so that it finds stale what ${writes} would write: "${checking}".`,
      });
  }
  if (scripts.lint !== 'hono-espalier lint')
    emit({
      code: 'other-lint',
      message:
        'lint is hono-espalier lint, which finds changes of what is locked or frozen.',
    });
  if (scripts.build !== 'tsc -p tsconfig.build.json')
    emit({
      code: 'build',
      message:
        'build is tsc -p tsconfig.build.json, which writes dist/, what the image runs.',
    });
  const isBuiltTarget = (target, built) =>
    target === built ||
    (typeof target === 'object' &&
      target !== null &&
      !Array.isArray(target) &&
      target.default === built);
  if (
    !isBuiltTarget(imports?.['#src/*'], './dist/*') &&
    !isBuiltTarget(imports?.['#src/*.js'], './dist/*.js')
  )
    emit({
      code: 'built-imports',
      message:
        'What is built imports by #src/ what is built: "imports": { "#src/*": "./dist/*" } (or conditional with "default": "./dist/*"). tsconfig.json says the same of src/, for what runs that.',
    });
  const versions = Object.entries({ ...dependencies, ...devDependencies });
  for (const [name, version] of versions)
    if (!/^\d+\.\d+\.\d+$/.test(version) && version !== 'workspace:*')
      emit({
        code: 'exact-version',
        message: `The version of ${name} is exact: install with --save-exact (or workspace:* in a monorepo).`,
      });
}
