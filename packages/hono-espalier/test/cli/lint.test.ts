/** `hono-espalier lint`: workspace unlock isolation, and approval of the config and the pinned framework version. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
// @ts-expect-error -- a module of the CLI, which is JavaScript.
import { asksForApproval } from '../../cli/approval.mjs';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const bin = path.join(pkgRoot, 'cli/bin.mjs');
const pkgVersion = (
  JSON.parse(readFileSync(path.join(pkgRoot, 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
);

function makeProject(dir: string, name: string): void {
  mkdirSync(path.join(dir, 'espalier'), { recursive: true });
  writeFileSync(
    path.join(dir, 'espalier.config.yaml'),
    `name: ${name}\nroot: espalier\nignoreFiles: []\nlint:\n  jobs: 1\nskip:\n  - AGENTS.md\n  - .git\n`,
  );
  writeFileSync(path.join(dir, '.espalierignore'), '.git\n');
  writeFileSync(
    path.join(dir, 'espalier/ESPALIER.mjs'),
    "export const needsApproval = { rules: true };\nexport const description = 'test';\n",
  );
  writeFileSync(
    path.join(dir, 'espalier/package.json.mjs'),
    "export const description = 'pkg';\n",
  );
  writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({
      name,
      dependencies: { 'hono-espalier': pkgVersion },
      devDependencies: { espalier: '0.19.0' },
    }) + '\n',
  );
}

function runLint(dir: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [bin, 'lint', ...args],
    { cwd: dir, encoding: 'utf8', env: cleanEnv },
  );
  return { status, output: stdout + stderr };
}

function git(dir: string, ...args: string[]): void {
  execFileSync('git', args, { cwd: dir, env: cleanEnv, stdio: 'pipe' });
}

function commit(dir: string, message = 'init'): void {
  git(dir, 'add', '--all');
  git(
    dir,
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@localhost',
    'commit',
    '--no-gpg-sign',
    '-m',
    message,
  );
}

describe('hono-espalier lint', () => {
  test('isolates unlock files by workspace path in a monorepo', (t) => {
    const repo = mkdtempSync(path.join(tmpdir(), 'lint-mono-'));
    t.after(() => {
      rmSync(repo, { recursive: true, force: true });
    });
    const one = path.join(repo, 'services/one');
    const two = path.join(repo, 'services/two');
    makeProject(one, 'one');
    makeProject(two, 'two');
    git(repo, 'init');
    commit(repo);

    assert.equal(runLint(one).status, 0);
    assert.equal(runLint(two).status, 0);

    appendFileSync(path.join(one, 'espalier/ESPALIER.mjs'), '// edit\n');
    appendFileSync(path.join(two, 'espalier/ESPALIER.mjs'), '// edit\n');
    assert.notEqual(runLint(one).status, 0);
    assert.notEqual(runLint(two).status, 0);

    assert.equal(runLint(one, '--unlock').status, 0);
    assert.ok(
      existsSync(path.join(repo, '.git/architecture-unlock-services-one')),
    );
    assert.equal(
      existsSync(path.join(repo, '.git/architecture-unlock')),
      false,
    );
    assert.equal(
      existsSync(path.join(repo, '.git/architecture-unlock-services-two')),
      false,
    );
    assert.equal(runLint(one).status, 0);
    assert.notEqual(runLint(two).status, 0);
  });

  test('guards espalier.config.yaml and pinned hono-espalier / espalier versions where the rules need approval', (t) => {
    const repo = mkdtempSync(path.join(tmpdir(), 'lint-versions-'));
    t.after(() => {
      rmSync(repo, { recursive: true, force: true });
    });
    makeProject(repo, 'root');
    git(repo, 'init');
    commit(repo);

    // Changing pinned hono-espalier version is rejected without approval.
    writeFileSync(
      path.join(repo, 'package.json'),
      JSON.stringify({
        name: 'root',
        dependencies: { 'hono-espalier': '9.9.9' },
        devDependencies: { espalier: '0.19.0' },
      }) + '\n',
    );
    const bumped = runLint(repo);
    assert.notEqual(bumped.status, 0);
    assert.match(bumped.output, /hono-espalier changed from .* to 9\.9\.9/);

    // Unlocking permits the commit.
    assert.equal(runLint(repo, '--unlock').status, 0);
    assert.ok(existsSync(path.join(repo, '.git/architecture-unlock')));
    assert.equal(runLint(repo).status, 0);
  });

  test('leaves them free in a project that asks no approval for its rules', (t) => {
    const repo = mkdtempSync(path.join(tmpdir(), 'lint-free-'));
    t.after(() => {
      rmSync(repo, { recursive: true, force: true });
    });
    makeProject(repo, 'root');
    writeFileSync(
      path.join(repo, 'espalier/ESPALIER.mjs'),
      "export const description = 'test';\n",
    );
    git(repo, 'init');
    commit(repo);
    appendFileSync(path.join(repo, 'espalier.config.yaml'), '# edit\n');
    assert.equal(runLint(repo).status, 0);
  });
});

describe('whether a module asks for approval', () => {
  for (const text of [
    'export const needsApproval = { rules: true };',
    "export const needsApproval = { 'rules': true };",
    'export const needsApproval = { rules: false, files: true };',
    'export const needsApproval = {\n  // why\n  rules: true,\n};',
    // What is not read is taken to ask.
    'const needsApproval = { rules: true };\nexport { needsApproval };',
    "export * from './shared.mjs';",
  ])
    test(`it does: ${text}`, () => {
      assert.equal(asksForApproval(text), true);
    });
  for (const text of [
    '',
    "export const description = 'x';",
    'export const needsApproval = { rules: false };',
    'export const needsApproval = { rules: false, files: false };',
  ])
    test(`it does not: ${text || 'nothing'}`, () => {
      assert.equal(asksForApproval(text), false);
    });
});
