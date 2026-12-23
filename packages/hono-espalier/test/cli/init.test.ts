/** `hono-espalier init`: scaffolds pure-HTTP, Postgres, and Postgres+migrations APIs that pass every check. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const cinemaRoot = path.resolve(pkgRoot, '../../examples/cinema');
const bin = path.join(pkgRoot, 'cli/bin.mjs');

const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(GIT_|NODE_TEST_CONTEXT$)/.test(name),
  ),
);

function scaffold(
  t: TestContext,
  name: string,
  extraFlags: readonly string[],
) {
  const manager = extraFlags.includes('--npm') ? 'npm' : 'pnpm';
  const parent = mkdtempSync(path.join(tmpdir(), 'hono-init-'));
  t.after(() => {
    rmSync(parent, { recursive: true, force: true });
  });
  const dir = path.join(parent, name);
  const run = (cwd: string, command: string, ...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(command, args, {
      cwd,
      encoding: 'utf8',
      env: cleanEnv,
      maxBuffer: 1 << 27,
    });
    return { status, output: stdout + stderr };
  };
  const passes = (cwd: string, command: string, ...args: string[]) => {
    const result = run(cwd, command, ...args);
    assert.equal(
      result.status,
      0,
      `${command} ${args.join(' ')}\n${result.output}`,
    );
    return result.output;
  };

  passes(parent, process.execPath, bin, 'init', name, ...extraFlags);
  symlinkSync(
    path.join(cinemaRoot, 'node_modules'),
    path.join(dir, 'node_modules'),
  );
  passes(dir, 'git', 'init');
  writeFileSync(path.join(dir, '.git/info/exclude'), 'node_modules\n');
  passes(dir, manager, 'run', 'openapi');
  passes(dir, manager, 'run', 'guidance');
  passes(dir, manager, 'run', 'fmt');
  const commit = (message: string) => {
    passes(dir, 'git', 'add', '--all');
    passes(
      dir,
      'git',
      '-c',
      'user.name=init',
      '-c',
      'user.email=init@localhost',
      'commit',
      '--no-gpg-sign',
      '-m',
      message,
    );
  };
  commit('Initial commit');
  return { dir, run, passes, commit };
}

describe('hono-espalier init', () => {
  test('pure HTTP API (default) has no database assumptions and passes check', (t) => {
    const { dir, passes } = scaffold(t, 'pure-http-api', ['--pnpm']);
    assert.equal(existsSync(path.join(dir, 'compose.yaml')), false);
    assert.equal(existsSync(path.join(dir, 'database.config.ts')), false);
    assert.equal(existsSync(path.join(dir, 'src/database')), false);
    assert.equal(existsSync(path.join(dir, 'migrations')), false);
    const pkg = JSON.parse(
      readFileSync(path.join(dir, 'package.json'), 'utf8'),
    ) as { dependencies: Record<string, string>; packageManager?: string };
    assert.match(pkg.packageManager ?? '', /^pnpm@\d+\.\d+\.\d+$/);
    assert.equal(pkg.dependencies.kysely, undefined);
    assert.equal(pkg.dependencies.pg, undefined);
    passes(dir, 'pnpm', 'run', 'check');
  });

  test('--postgres scaffolds Postgres/Kysely without local migrations and passes check', (t) => {
    const { dir, passes } = scaffold(t, 'pg-api', ['--pnpm', '--postgres']);
    assert.equal(existsSync(path.join(dir, 'compose.yaml')), true);
    assert.equal(existsSync(path.join(dir, 'database.config.ts')), true);
    assert.equal(existsSync(path.join(dir, 'src/database/types.ts')), true);
    assert.equal(existsSync(path.join(dir, 'migrations')), false);
    assert.equal(existsSync(path.join(dir, 'src/database/types.gen.ts')), false);
    passes(dir, 'pnpm', 'run', 'check');
  });

  test('--with-migrations scaffolds Postgres/Kysely + goose migrations and passes check', (t) => {
    const { dir, passes } = scaffold(t, 'pg-mig-api', [
      '--pnpm',
      '--with-migrations',
    ]);
    assert.equal(existsSync(path.join(dir, 'migrations/.gitkeep')), true);
    assert.equal(existsSync(path.join(dir, 'src/database/types.gen.ts')), true);
    passes(dir, 'pnpm', 'run', 'check');
  });

  for (const manager of ['npm', 'pnpm'])
    test(`the locks job of a project of ${manager} runs, and fails on a locked change that is committed`, (t) => {
      const { dir, passes, run, commit } = scaffold(t, `${manager}-locks`, [
        `--${manager}`,
      ]);
      const workflow = readFileSync(
        path.join(dir, '.github/workflows/verify.yml'),
        'utf8',
      );
      const [, command] = /^ +- run: (.* --base .*)$/m.exec(workflow) ?? [];
      assert.ok(command, workflow);
      const asked = ['-c', `GITHUB_BASE_REF=main; ${command}`];
      passes(dir, 'git', 'update-ref', 'refs/remotes/origin/main', 'HEAD');
      passes(dir, 'sh', ...asked);

      const config = path.join(dir, 'espalier.config.yaml');
      writeFileSync(config, `${readFileSync(config, 'utf8')}# edit\n`);
      commit('A locked change');
      const { status, output } = run(dir, 'sh', ...asked);
      assert.notEqual(status, 0);
      assert.match(output, /espalier\.config\.yaml changed, which is locked/);
    });
});
