/**
 * `espalier lint` against the last commit, or against what `--base` names: what breaks a rule, and what
 * changes something that was locked or frozen there (including espalier.config.yaml, .espalierignore, and
 * pinned hono-espalier / espalier package versions).
 *
 * With `--unlock` it lets the next commit change those, which is a person's to say. It holds for the commit
 * it was said on, so it is over once there is another.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const PKG_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PKG_META = JSON.parse(
  readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'),
);

const espalierApiPath = fileURLToPath(import.meta.resolve('espalier'));
const espalierBin = path.resolve(path.dirname(espalierApiPath), 'cli.js');

const CONFIGURATION = [':(glob)**/espalier.config.yaml', '.espalierignore'];
const PINNED_TOOLS = [PKG_META.name, 'espalier'];

function git(...args) {
  const { status, stdout, stderr } = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
  });
  if (status === 0) return stdout.trim();
  process.stderr.write(stderr);
  process.exit(2);
}

function gitOptional(...args) {
  const { status, stdout } = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
  });
  return status === 0 ? stdout : undefined;
}

const lint = (...args) =>
  spawnSync(process.execPath, [espalierBin, 'lint', ...args], {
    cwd: root,
    stdio: 'inherit',
  }).status ?? 2;

/** Whether the project's architecture is locked at `base`. */
function isLockedAt(base) {
  const rules = gitOptional('show', `${base}:./espalier/ESPALIER.mjs`) ?? '';
  if (/^export const locked = true;?\s*$/m.test(rules)) return true;
  const config = gitOptional('show', `${base}:./espalier.config.yaml`) ?? '';
  const [, extended] = /^\s*extends:\s*['"]?([^'"\s#]+)/m.exec(config) ?? [];
  if (!extended) return false;
  // Unlocked composable bases (/base, /postgres-base) do not lock the root.
  return !/\/(base|postgres-base)$/.test(extended);
}

/** The files of the configuration that are not as they were at a commit whose espalier is locked. */
function reconfigured(base) {
  if (!isLockedAt(base)) return [];
  return [
    git('diff', '--name-only', '--relative', base, '--', ...CONFIGURATION),
    git('ls-files', '--others', '--exclude-standard', '--', ...CONFIGURATION),
  ]
    .flatMap((files) => files.split('\n'))
    .filter((file) => file !== '');
}

/** Pinned framework/espalier version changes in package.json (or mismatched installed version) when locked. */
function versionChanges(base) {
  if (!isLockedAt(base)) return [];
  const beforeText = gitOptional('show', `${base}:./package.json`);
  const afterPath = path.join(root, 'package.json');
  if (!beforeText || !existsSync(afterPath)) return [];
  let before;
  let after;
  try {
    before = JSON.parse(beforeText);
    after = JSON.parse(readFileSync(afterPath, 'utf8'));
  } catch {
    return [];
  }
  const versionOf = (pkg, name) =>
    pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
  const findings = [];
  for (const name of PINNED_TOOLS) {
    const was = versionOf(before, name);
    const now = versionOf(after, name);
    if (was !== now)
      findings.push(
        `${name} changed from ${was ?? 'absent'} to ${now ?? 'absent'} in package.json`,
      );
    else if (
      name === PKG_META.name &&
      was &&
      /^\d+\.\d+\.\d+$/.test(was) &&
      was !== PKG_META.version
    )
      findings.push(
        `installed ${name}@${PKG_META.version} does not match ${base}'s pinned version ${was}`,
      );
  }
  return findings;
}

const [flag, named, ...others] = process.argv.slice(2);
const prefix = git('rev-parse', '--show-prefix');
const own = prefix ? `-${prefix.replace(/\/$/, '').replaceAll('/', '-')}` : '';
const unlock = path.resolve(
  root,
  git('rev-parse', '--git-path', `architecture-unlock${own}`),
);

if (flag === '--unlock' && named === undefined) {
  writeFileSync(unlock, git('rev-parse', 'HEAD'));
  process.stdout.write(
    'The next commit may change what is locked or frozen.\n',
  );
} else if (flag === undefined) {
  const unlocked =
    existsSync(unlock) &&
    readFileSync(unlock, 'utf8') === git('rev-parse', 'HEAD');
  process.exitCode = unlocked ? lint() : against('HEAD');
} else if (flag === '--base' && named !== undefined && others.length === 0)
  process.exitCode = against(named);
else {
  process.stderr.write(
    'Usage: hono-espalier lint [--base <commit> | --unlock]\n',
  );
  process.exitCode = 2;
}

function against(base) {
  const status = lint('--base', base);
  const changed = reconfigured(base);
  const versions = versionChanges(base);
  if (changed.length === 0 && versions.length === 0) return status;
  if (changed.length > 0)
    process.stderr.write(
      `${changed.join(' and ')} changed, which is locked with the espalier. A person lets the next commit change it with architecture:unlock.\n`,
    );
  if (versions.length > 0)
    process.stderr.write(
      `${versions.join('; ')}, which is locked with the espalier. A person lets the next commit change it with architecture:unlock.\n`,
    );
  return status === 0 ? 1 : status;
}
