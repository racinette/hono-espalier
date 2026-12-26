/**
 * Sets up a project that is there already, in its folder:
 *   hono-espalier adopt [--dry-run] [--name <pkg>] [--npm | --pnpm] [--workspace] [--http | --postgres | --with-migrations]
 *
 * It adds what the project lacks of the set-up that `init` gives a new one: the files, and what package.json
 * misses. It never changes what is there: that is listed, and `--dry-run` shows how it differs. The source is
 * the project's own to move, by what `espalier lint` says. Run again, it adds what has come since.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import * as prettier from 'prettier';
import { asksForApproval } from './approval.mjs';
import { EXECUTABLE, PACKAGE_NAME, setupOf } from './setup.mjs';

const USAGE =
  'Usage: hono-espalier adopt [--dry-run] [--name <pkg>] [--npm | --pnpm] [--workspace] [--http | --postgres | --with-migrations]';
const refuse = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};

const root = process.cwd();
const args = process.argv.slice(2);
const flags = new Set();
let named;
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--help' || arg === '-h') {
    process.stdout.write(`${USAGE}\n`);
    process.exit(0);
  } else if (arg === '--name' && args[i + 1] !== undefined) named = args[++i];
  else if (
    [
      '--dry-run',
      '--npm',
      '--pnpm',
      '--workspace',
      '--http',
      '--postgres',
      '--with-migrations',
    ].includes(arg)
  )
    flags.add(arg);
  else refuse(`Unknown argument: ${arg}\n${USAGE}`);
}
for (const several of [
  ['--npm', '--pnpm'],
  ['--http', '--postgres', '--with-migrations'],
])
  if (several.filter((flag) => flags.has(flag)).length > 1)
    refuse(`Name one of ${several.join(', ')}.\n${USAGE}`);

const there = (file) => existsSync(join(root, file));
const textOf = (file) => readFileSync(join(root, file), 'utf8');

if (!there('package.json'))
  refuse(
    'There is no package.json here. Run it in the folder of the project, or make a new one with `hono-espalier init <directory>`.',
  );
const manifestText = textOf('package.json');
let own;
try {
  own = JSON.parse(manifestText);
} catch (error) {
  refuse(`package.json is not JSON: ${error.message}`);
}

/** The folders from the project's up to its repository's, or its own alone where it is in none. */
function foldersUp() {
  const { status, stdout } = spawnSync('git', ['rev-parse', '--show-cdup'], {
    cwd: root,
    encoding: 'utf8',
  });
  const steps = status === 0 ? stdout.split('/').length - 1 : 0;
  const folders = [root];
  for (let i = 0; i < steps; i += 1) folders.push(dirname(folders.at(-1)));
  return folders;
}
const folders = foldersUp();

function managerOf() {
  if (flags.has('--npm')) return 'npm';
  if (flags.has('--pnpm')) return 'pnpm';
  for (const folder of folders) {
    const has = (file) => existsSync(join(folder, file));
    if (has('pnpm-lock.yaml') || has('pnpm-workspace.yaml')) return 'pnpm';
    if (has('package-lock.json')) return 'npm';
  }
  const [, manager] = /^(\w+)@/.exec(own.packageManager ?? '') ?? [];
  if (manager === 'npm' || manager === 'pnpm') return manager;
  return refuse(
    'There is no lockfile of npm or pnpm to tell which the project uses: name it, --npm or --pnpm.',
  );
}

/** What the project keeps: as its configuration says where it extends a base, or as its files and packages do. */
function databaseOf() {
  if (flags.has('--with-migrations'))
    return { postgres: true, withMigrations: true, by: '--with-migrations' };
  if (flags.has('--postgres'))
    return { postgres: true, withMigrations: false, by: '--postgres' };
  if (flags.has('--http'))
    return { postgres: false, withMigrations: false, by: '--http' };
  if (there('espalier.config.yaml')) {
    const [, base] =
      /^extends:\s*['"]?hono-espalier\/espalier(\S*?)['"]?\s*(?:#.*)?$/m.exec(
        textOf('espalier.config.yaml'),
      ) ?? [];
    if (base !== undefined)
      return {
        postgres: base.startsWith('/postgres'),
        withMigrations: base === '/postgres-migrations',
        by: 'espalier.config.yaml',
      };
  }
  const packages = { ...own.dependencies, ...own.devDependencies };
  const [used] = ['kysely', 'pg'].filter((name) => name in packages);
  if (used === undefined)
    return {
      postgres: false,
      withMigrations: false,
      by: 'package.json, which has neither pg nor kysely',
    };
  const goose = globSync('migrations/*.sql', { cwd: root }).some((file) =>
    /^-- \+goose Up\s*$/m.test(textOf(file)),
  );
  return {
    postgres: true,
    withMigrations: goose,
    by: goose ? `${used}, and the goose migrations of migrations/` : used,
  };
}

const manager = managerOf();
const workspace =
  flags.has('--workspace') ||
  folders.slice(1).some((folder) => existsSync(join(folder, 'package.json')));
const { by, ...database } = databaseOf();
const name = named ?? own.name ?? basename(root).toLowerCase();
if (!PACKAGE_NAME.test(name))
  refuse(
    `"${name}" is not a name the set-up can use: give one with --name, such as my-api.`,
  );
const { extendsTarget, tags, runCmd, manifest, files } = setupOf({
  name,
  manager,
  workspace,
  ...database,
});

/** Whether what package.json has in the place of what a new project has is to be looked at. */
function matters(key, each, has, value) {
  if (key === 'engines') return false;
  // Every version is exact, and espalier's is that of the rules.
  if (key.endsWith('ependencies'))
    return (
      !/^(\d+\.\d+\.\d+\S*|workspace:\*)$/.test(has) || each === 'espalier'
    );
  if (key === 'scripts')
    return each === 'build' || /^(hono-)?espalier /.test(value);
  return true;
}

// package.json: what is not there is added, and what is there and other is said.
const added = [];
const other = [];
const next = structuredClone(own);
const PRETTIER = ['.prettierrc*', 'prettier.config.*'];
for (const [key, wanted] of Object.entries(manifest)) {
  if (['name', 'private', 'version'].includes(key)) continue;
  if (key === 'type') {
    // It says how each .js file of the project is read, so it is not added beside files that are there.
    if (own.type !== wanted)
      other.push(
        `type is ${JSON.stringify(own.type)}, and "${wanted}" is needed`,
      );
  } else if (key === 'prettier') {
    if (
      own.prettier === undefined &&
      globSync(PRETTIER, { cwd: root }).length === 0
    ) {
      next.prettier = wanted;
      added.push('prettier');
    }
  } else if (typeof wanted === 'string') {
    if (own[key] === undefined) {
      next[key] = wanted;
      added.push(key);
    }
  } else
    for (const [each, value] of Object.entries(wanted)) {
      const isPackage = key === 'dependencies' || key === 'devDependencies';
      const has = isPackage
        ? (own.dependencies?.[each] ?? own.devDependencies?.[each])
        : own[key]?.[each];
      if (has === undefined) {
        next[key] = { ...next[key], [each]: value };
        added.push(`${key} ${each}`);
      } else if (has !== value && matters(key, each, has, value))
        other.push(
          `${key} ${each} is ${JSON.stringify(has)}, and a new project has ${JSON.stringify(value)}`,
        );
    }
}
// Packages that were added are in the order npm and pnpm keep.
for (const key of ['dependencies', 'devDependencies'])
  if (next[key])
    next[key] = Object.fromEntries(
      Object.entries(next[key]).sort(([one], [two]) => (one < two ? -1 : 1)),
    );

const LISTS = ['.gitignore', '.espalierignore', '.prettierignore'];
/** What makes a file that is there do its part, however the project words the rest of it. */
const ENOUGH = {
  'espalier.config.yaml': (text) =>
    /^extends:\s*['"]?hono-espalier\/espalier/m.test(text) &&
    /^\s+released:\s*\S/m.test(text),
  'espalier/ESPALIER.mjs': asksForApproval,
  'eslint.config.js': (text) => text.includes('hono-espalier/eslint'),
  'tsconfig.json': (text) => text.includes('hono-espalier/tsconfig.json'),
  'tsconfig.build.json': (text) => text.includes('./tsconfig.json'),
  '.nvmrc': (text) => /^\d+\.\d+\.\d+\s*$/.test(text),
  '.githooks/pre-commit': (text) => /run check\b/.test(text),
  '.github/workflows/verify.yml': (text) =>
    /run verify\b/.test(text) && /\blint\b.* --base /.test(text),
  '.github/dependabot.yml': () => true,
};
/** Whether a file that is there lacks what a new project's has: of a list, one of its lines. */
function lacks(file, text) {
  const has = textOf(file);
  if (LISTS.includes(file)) {
    const linesOf = (list) =>
      list
        .split('\n')
        .map((line) => line.trim().replace(/\/$/, ''))
        .filter((line) => line !== '' && !line.startsWith('#'));
    const own = linesOf(has);
    return linesOf(text).some((line) => !own.includes(line));
  }
  const enough = ENOUGH[file] ?? ((own) => /\bneedsApproval\b/.test(own));
  return !enough(has);
}

/** A file as the project formats its own. */
async function formatted(file, text) {
  const filepath = join(root, file);
  const { inferredParser } = await prettier.getFileInfo(filepath);
  if (inferredParser === null) return text;
  const config = await prettier.resolveConfig(filepath, { editorconfig: true });
  return prettier.format(text, { ...(config ?? next.prettier), filepath });
}
for (const [file, text] of files) files.set(file, await formatted(file, text));

const missing = [...files].filter(([file]) => !there(file));
const kept = [...files].filter(
  ([file, text]) => there(file) && lacks(file, text),
);
const dry = flags.has('--dry-run');

const say = (line = '') => process.stdout.write(`${line}\n`);
const list = (title, lines) => {
  if (lines.length === 0) return;
  say(`\n${title}`);
  for (const line of lines) say(`  ${line}`);
};

say(
  `${name}: ${extendsTarget}, by ${by}; ${manager}${workspace ? ', in a workspace' : ''}.`,
);
if (!dry) {
  for (const [file, text] of missing) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
    if (EXECUTABLE.includes(file)) chmodSync(join(root, file), 0o755);
  }
  if (added.length > 0) {
    const [, indent = '  '] = /^([ \t]+)"/m.exec(manifestText) ?? [];
    writeFileSync(
      join(root, 'package.json'),
      `${JSON.stringify(next, null, indent)}\n`,
    );
  }
}
list(
  dry ? 'Would write:' : 'Wrote:',
  missing.map(([file]) => file),
);
list(dry ? 'Would add to package.json:' : 'Added to package.json:', added);
list('Left as it is in package.json:', other);
list(
  `Left as it is, and it lacks what a new project has${dry ? '' : ' (--dry-run shows how)'}:`,
  kept.map(([file]) => file),
);
if (missing.length + added.length + other.length + kept.length === 0)
  say('\nIt has all of the set-up.');

if (dry) {
  const wanted = mkdtempSync(join(tmpdir(), 'hono-adopt-'));
  for (const [file, text] of kept) {
    writeFileSync(join(wanted, 'file'), text);
    const { stdout } = spawnSync(
      'git',
      [
        'diff',
        '--no-index',
        '--no-color',
        '--',
        join(root, file),
        join(wanted, 'file'),
      ],
      { encoding: 'utf8' },
    );
    say(`\n--- ${file}\n+++ as a new project has it`);
    // The names git gives the two are of this machine alone.
    say(stdout.replace(/^[\s\S]*?(?=^@@)/m, '').trimEnd());
  }
  rmSync(wanted, { recursive: true, force: true });
  say('\nNothing was written.');
  process.exit(0);
}

const exec = manager === 'pnpm' ? 'pnpm exec' : 'npx';
/** Whether the packages that lint needs are installed where the project finds them. */
function isInstalled() {
  const { resolve } = createRequire(join(root, 'package.json'));
  try {
    resolve('hono-espalier/espalier');
    return existsSync(join(root, 'node_modules/.bin/espalier'));
  } catch {
    return false;
  }
}

if (
  added.some((each) => /^(dev)?[dD]ependencies /.test(each)) ||
  !isInstalled()
)
  list('Next:', [
    `${manager} install`,
    ...(workspace ? [] : [`${runCmd} hooks`]),
    `${exec} hono-espalier lint, which lists what is to be moved`,
    `${exec} espalier build, which writes what belongs where`,
  ]);
else {
  say('\nWhat is to be moved or mended yet, by espalier lint:');
  spawnSync(join(root, 'node_modules/.bin/espalier'), ['lint'], {
    cwd: root,
    stdio: 'inherit',
  });
}
if (missing.some(([file]) => file === 'espalier.config.yaml'))
  say(
    `\nA release is a tag, ${tags}. If every merge goes live, set lint.released in espalier.config.yaml to origin/main.`,
  );
