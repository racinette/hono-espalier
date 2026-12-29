/**
 * What a project on hono-espalier is set up with, apart from its source: its package.json, the configuration of
 * espalier, ESLint and TypeScript, what asks for approval, the commit hook and the workflow. `init` writes it
 * all, and `adopt` what a project lacks of it.
 */
import * as prettier from 'prettier';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PKG = JSON.parse(
  readFileSync(
    join(dirname(dirname(fileURLToPath(import.meta.url))), 'package.json'),
    'utf8',
  ),
);
export const nodeVersion = '24.23.0';
const PNPM = 'pnpm@12.11.2';

const PART = '[a-z][a-z0-9]*(-[a-z0-9]+)*';
export const PACKAGE_NAME = new RegExp(`^(@${PART}/)?${PART}$`);

/** The files that are run. */
export const EXECUTABLE = ['.githooks/pre-commit'];

/**
 * The set-up of a project, by its `name`, its `manager`, npm or pnpm, whether it is in a `workspace`, and what it
 * keeps: `postgres`, and `withMigrations`. The image is built from `context`, the root of the workspace. `files` has
 * the text of each by its path, and `manifest` its package.json.
 */
/** A file's text as Prettier writes it by the settings the file is under, or by these where it is under none. */
export async function formatted(filepath, text, settings) {
  const { inferredParser } = await prettier.getFileInfo(filepath);
  if (inferredParser === null) return text;
  const config = await prettier.resolveConfig(filepath, { editorconfig: true });
  return prettier.format(text, { ...(config ?? settings), filepath });
}

export function setupOf({
  name,
  manager,
  workspace,
  postgres,
  withMigrations,
  context = workspace ? '../..' : '.',
}) {
  const files = new Map();
  const write = (file, text) => files.set(file, text);
  const slug = name.startsWith('@') ? name.slice(1).replace('/', '-') : name;

  const runCmd = manager === 'pnpm' ? 'pnpm run' : 'npm run';
  const extendsTarget = withMigrations
    ? 'hono-espalier/espalier/postgres-migrations'
    : postgres
      ? 'hono-espalier/espalier/postgres'
      : 'hono-espalier/espalier';

  // 1. package.json
  const scripts = {
    ...(!workspace && { hooks: 'git config core.hooksPath .githooks' }),
    serve:
      'tsx --env-file-if-exists=envs/serve.env --import ./src/bin/shared/tracing.ts src/bin/serve.ts',
    build: 'tsc -p tsconfig.build.json',
    'build:wire': 'hono-espalier build-wire',
    ...(postgres && {
      'db:up': 'docker compose up -d --wait',
      'db:down': 'docker compose down',
      'db:reset':
        'tsx --env-file-if-exists=envs/serve.env node_modules/hono-espalier/cli/db-reset.mjs',
    }),
    ...(withMigrations && {
      'db:types': 'hono-espalier db-types',
      'db:types:check': 'hono-espalier db-types --check',
    }),
    image: `docker build --file docker/Dockerfile --tag ${slug} ${context}`,
    routes: 'hono-espalier routes',
    'routes:check': 'hono-espalier routes --check',
    openapi: 'hono-espalier openapi',
    'openapi:check': 'hono-espalier openapi --check',
    'openapi:breaks': 'hono-espalier openapi-breaks',
    fmt: 'prettier --write .',
    'fmt:check': 'prettier --check .',
    typecheck: 'tsc -p tsconfig.json',
    lint: 'hono-espalier lint',
    'architecture:unlock': 'hono-espalier lint --unlock',
    'lint:code': 'eslint . --max-warnings 0',
    guidance: 'espalier build',
    'guidance:check': 'espalier build --check',
    test: 'node --import tsx --test --test-isolation=none --test-timeout=60000 "test/unit/**/*.test.ts"',
    ...(postgres && {
      'test:integration':
        'node --import tsx --test --test-concurrency=1 "test/integration/**/*.test.ts"',
    }),
    untested: 'hono-espalier untested',
    check: [
      `${runCmd} routes:check`,
      `${runCmd} openapi:check`,
      ...(withMigrations ? [`${runCmd} db:types:check`] : []),
      `${runCmd} lint`,
      `${runCmd} guidance:check`,
      `${runCmd} fmt:check`,
      `${runCmd} typecheck`,
      `${runCmd} lint:code`,
      `${runCmd} test`,
    ].join(' && '),
    verify: postgres
      ? `${runCmd} db:up && ${runCmd} check && ${runCmd} test:integration`
      : `${runCmd} check`,
  };

  const dependencies = {
    '@hono/node-server': PKG.dependencies['@hono/node-server'],
    '@hono/zod-openapi': PKG.dependencies['@hono/zod-openapi'],
    'hono-espalier': PKG.version,
    ...(postgres && {
      kysely: PKG.devDependencies.kysely,
      pg: PKG.devDependencies.pg,
    }),
    pino: PKG.dependencies.pino,
    zod: PKG.dependencies.zod,
  };

  const devDependencies = {
    ...(postgres && {
      '@electric-sql/pglite': PKG.devDependencies['@electric-sql/pglite'],
    }),
    '@types/node': PKG.devDependencies['@types/node'],
    ...(postgres && {
      '@types/pg': PKG.devDependencies['@types/pg'],
    }),
    eslint: PKG.devDependencies.eslint,
    espalier: PKG.dependencies.espalier,
    ...(withMigrations && {
      'kysely-codegen': PKG.devDependencies['kysely-codegen'],
    }),
    ...(postgres && {
      'pgsql-parser': PKG.devDependencies['pgsql-parser'],
    }),
    prettier: PKG.dependencies.prettier,
    tsx: PKG.dependencies.tsx,
    typescript: PKG.dependencies.typescript,
  };

  const manifest = {
    name,
    private: true,
    version: '0.1.0',
    type: 'module',
    // The workflow's pnpm/action-setup and the image's corepack take pnpm's version from here.
    ...(manager === 'pnpm' && !workspace && { packageManager: PNPM }),
    engines: { node: '>=24.11.1' },
    imports: { '#src/*': './dist/*' },
    scripts,
    prettier: { singleQuote: true },
    dependencies,
    devDependencies,
  };

  // pnpm fails an install that leaves a script unsaid. esbuild's only checks the program it has with it.
  if (manager === 'pnpm' && !workspace)
    write('pnpm-workspace.yaml', 'allowBuilds:\n  esbuild: false\n');

  // 2. Espalier config & local overlay root
  // The tags of a workspace are of all that is in it, so a release of this project names it.
  const tags = workspace ? `${slug}@*` : 'v*';
  write(
    'espalier.config.yaml',
    `name: ${slug}

extends: "${extendsTarget}"

root: espalier

ignoreFiles:
  - .gitignore

lint:
  jobs: 1
  # A release is a tag of this form. What the last one has is held: its endpoints with a version${withMigrations ? ', and its migrations' : ''}.
  # Where every merge goes live, it is origin/main.
  released: ${tags}

build:
  filename: AGENTS.md

skip:
  - AGENTS.MD
  - AGENTS.md
  - .git
  - .gitkeep
`,
  );
  // What a base asks approval for covers the base alone, so the project says it for itself.
  const approvals = {
    'ESPALIER.mjs': '{ rules: true }',
    'src/routes/api/ESPALIER.mjs': '{ rules: false }',
    ...(withMigrations && { 'migrations/ESPALIER.mjs': '{ rules: false }' }),
    'eslint.config.js.mjs': '{ files: true }',
    'tsconfig.json.mjs': '{ files: true }',
    ...(!workspace && {
      '.githooks/pre-commit.mjs': '{ files: true }',
      '.github/workflows/verify.yml.mjs': '{ files: true }',
    }),
  };
  for (const [module, asked] of Object.entries(approvals))
    write(`espalier/${module}`, `export const needsApproval = ${asked};\n`);

  write(
    '.espalierignore',
    `# Git metadata; not a repository path.
.git

# What keeps a folder in git while it is empty.
.gitkeep
`,
  );

  write(
    '.gitignore',
    `node_modules/
dist/
coverage/
envs/*.env
!envs/*.env.example
*.tsbuildinfo
`,
  );

  write(
    '.prettierignore',
    `${manager === 'pnpm' && !workspace ? 'pnpm-lock.yaml\n' : ''}# Written by build.
dist
# Written by espalier build.
AGENTS.md
AGENTS.MD
`,
  );

  // 3. Tool presets
  write(
    'eslint.config.js',
    `// @ts-check
import { defineEslintConfig } from 'hono-espalier/eslint';

export default defineEslintConfig({
  tsconfigRootDir: import.meta.dirname,${postgres ? '\n  postgres: true,' : ''}
});
`,
  );

  write(
    'tsconfig.json',
    JSON.stringify(
      {
        extends: 'hono-espalier/tsconfig.json',
        compilerOptions: {
          paths: { '#src/*': ['./src/*'] },
        },
        include: [
          'src',
          'test',
          'eslint.config.js',
          ...(postgres ? ['database.config.ts'] : []),
        ],
      },
      null,
      2,
    ) + '\n',
  );

  write(
    'tsconfig.build.json',
    JSON.stringify(
      {
        extends: './tsconfig.json',
        compilerOptions: {
          noEmit: false,
          rootDir: 'src',
          outDir: 'dist',
          sourceMap: true,
        },
        include: ['src'],
      },
      null,
      2,
    ) + '\n',
  );

  // 7. Standalone repo files
  if (!workspace) {
    write('.nvmrc', `${nodeVersion}\n`);
    write(
      '.githooks/pre-commit',
      `#!/bin/sh
# Runs check before each commit; install once per clone with \`${runCmd} hooks\`.
output=$(${runCmd} check 2>&1)
status=$?
if [ $status -ne 0 ]; then
  printf '%s\\n' "$output"
  exit $status
fi
`,
    );

    const pnpmStep =
      manager === 'pnpm' ? '      - uses: pnpm/action-setup@v6\n' : '';
    const ciInstall =
      manager === 'pnpm'
        ? 'pnpm install --frozen-lockfile --ignore-scripts'
        : 'npm ci --ignore-scripts';
    // npm takes what follows `--` as the script's own arguments; pnpm hands the `--` to the script as well.
    const lintCmd = manager === 'pnpm' ? 'pnpm run lint' : 'npm run lint --';

    write(
      '.github/workflows/verify.yml',
      `name: Verify

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
${pnpmStep}      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
      - run: ${ciInstall}
      - run: ${runCmd} verify

  locks:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
${pnpmStep}      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
      - run: ${ciInstall}
      - run: ${lintCmd} --base "origin/$GITHUB_BASE_REF"
`,
    );

    write(
      '.github/dependabot.yml',
      `version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    ignore:
      # typescript-eslint takes no TypeScript from 6.1 on.
      - dependency-name: typescript
        versions: ['>=6.1.0']
      # Its types are those of the oldest Node that \`engines\` lets in.
      - dependency-name: '@types/node'
        update-types: ['version-update:semver-major']
${postgres ? "      - dependency-name: '@electric-sql/pglite'\n" : ''}  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
`,
    );
  }

  return { slug, runCmd, extendsTarget, tags, manifest, files };
}
