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

const cleanEnv = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(GIT_|NODE_TEST_CONTEXT$)/.test(name),
    ),
  ),
  // The packages of a project here are those of the example, by a link: pnpm is not to install into them.
  pnpm_config_verify_deps_before_run: 'false',
};

function scaffold(t: TestContext, name: string, extraFlags: readonly string[]) {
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
  // An install writes the lockfile, which the image copies; pnpm does by itself before it runs a script.
  if (manager === 'npm')
    writeFileSync(path.join(dir, 'package-lock.json'), '{}\n');
  symlinkSync(
    path.join(cinemaRoot, 'node_modules'),
    path.join(dir, 'node_modules'),
  );
  passes(dir, 'git', 'init');
  writeFileSync(path.join(dir, '.git/info/exclude'), 'node_modules\n');
  passes(dir, manager, 'run', 'openapi');
  passes(dir, manager, 'run', 'guidance');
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
    const { dir, passes, run } = scaffold(t, 'pg-api', [
      '--pnpm',
      '--postgres',
    ]);
    assert.equal(existsSync(path.join(dir, 'compose.yaml')), true);
    assert.equal(existsSync(path.join(dir, 'database.config.ts')), true);
    assert.equal(existsSync(path.join(dir, 'src/database/types.ts')), true);
    assert.equal(existsSync(path.join(dir, 'migrations')), false);
    assert.equal(
      existsSync(path.join(dir, 'src/database/types.gen.ts')),
      false,
    );
    passes(dir, 'pnpm', 'run', 'check');

    // The test of a new endpoint is to be filled in, and imports what is there.
    const cli = 'node_modules/hono-espalier/cli/bin.mjs';
    passes(dir, process.execPath, cli, 'endpoint', 'GET /api/v1/notes/{note}');
    const made = 'test/unit/routes/api/v1/notes/[note]/GET/route.test.ts';
    assert.match(
      readFileSync(path.join(dir, made), 'utf8'),
      /import \{ route \} from '[^']*\/GET\/route\.js';/,
    );
    assert.doesNotMatch(
      run(dir, 'pnpm', 'run', 'typecheck').output,
      /TS5097|TS2307/,
    );
  });

  test('--with-migrations scaffolds Postgres/Kysely + goose migrations and passes check', (t) => {
    const { dir, passes, run, commit } = scaffold(t, 'pg-mig-api', [
      '--pnpm',
      '--with-migrations',
    ]);
    assert.equal(existsSync(path.join(dir, 'migrations/.gitkeep')), true);
    assert.equal(existsSync(path.join(dir, 'src/database/types.gen.ts')), true);
    passes(dir, 'pnpm', 'run', 'check');

    // A rule, a file and a released migration do not change without approval.
    const migration = 'migrations/00001_first.sql';
    const step = '-- +goose Up\nSELECT 1;\n\n-- +goose Down\nSELECT 1;\n';
    writeFileSync(path.join(dir, migration), step);
    commit('A migration');
    const change = (file: string, text: string) => {
      writeFileSync(path.join(dir, file), text);
      const { status, output } = run(dir, 'pnpm', 'run', 'lint');
      passes(dir, 'git', 'checkout', '--', '.');
      return { status, output };
    };
    const edited = step.replace('SELECT 1', 'SELECT 2');
    assert.equal(change(migration, edited).status, 0);
    passes(dir, 'git', 'tag', 'v0.1.0');
    assert.match(change(migration, edited).output, /migration-released/);
    for (const [file, text] of [
      ['tsconfig.json', '{}\n'],
      ['eslint.config.js', 'export default [];\n'],
    ] as const) {
      assert.match(change(file, text).output, /file_changed/);
      // Nor does it change with what asks for approval taken out beside it.
      rmSync(path.join(dir, `espalier/${file}.mjs`));
      const { output } = change(file, text);
      assert.match(output, /file_changed/);
      assert.match(output, /approval_removed|rule_changed/);
    }
    assert.match(
      change('espalier/ESPALIER.mjs', 'export const fold = false;\n').output,
      /approval_removed|rule_changed/,
    );
  });

  test('a public endpoint holds once released, a private one does not, and a break that is allowed is not asked about again', (t) => {
    const { dir, passes, run, commit } = scaffold(t, 'public-api', ['--pnpm']);
    const file = path.join(dir, 'openapi.json');
    const described = JSON.parse(readFileSync(file, 'utf8')) as {
      paths: Record<string, object>;
    };
    const { '/api/alive': alive = {} } = described.paths;
    const write = (...paths: string[]) => {
      writeFileSync(
        file,
        `${JSON.stringify({ ...described, paths: Object.fromEntries(paths.map((each) => [each, alive])) }, null, 2)}\n`,
      );
    };
    const refused = (...args: string[]) => {
      const { status, output } = run(dir, 'pnpm', 'run', 'lint', ...args);
      assert.notEqual(status, 0);
      assert.match(output, /api-breaks +GET \/api\/v1\/one: is not there/);
    };
    write('/api/v1/one', '/api/v1/two', '/api/own');
    commit('What is released');
    write('/api/v1/two');
    passes(dir, 'pnpm', 'run', 'lint');
    write('/api/v1/one', '/api/v1/two', '/api/own');
    passes(dir, 'git', 'tag', 'v0.1.0');

    write('/api/v1/one', '/api/v1/two');
    passes(dir, 'pnpm', 'run', 'lint');
    write('/api/one', '/api/v1/two');
    refused();
    passes(dir, 'pnpm', 'run', 'architecture:unlock');
    passes(dir, 'pnpm', 'run', 'lint');
    commit('A break that is meant');
    write('/api/v1/two', '/api/v1/three');
    passes(dir, 'pnpm', 'run', 'lint');
    refused('--base', 'v0.1.0');
  });

  test('a release is a tag of the project, which in a workspace names it', (t) => {
    const released = (...flags: string[]) => {
      const parent = mkdtempSync(path.join(tmpdir(), 'hono-init-'));
      t.after(() => {
        rmSync(parent, { recursive: true, force: true });
      });
      const { status, stdout } = spawnSync(
        process.execPath,
        [bin, 'init', 'films', ...flags],
        { cwd: parent, encoding: 'utf8', env: cleanEnv },
      );
      assert.equal(status, 0);
      assert.match(stdout, /set lint\.released .* to origin\/main/);
      // `guidance` describes the repository, so there is one before it runs; a workspace has its own.
      const steps = /git init[^]*guidance[^]*git commit[^]*run check/;
      const readme = readFileSync(path.join(parent, 'films/README.md'), 'utf8');
      for (const text of [stdout, readme])
        if (flags.includes('--workspace'))
          assert.doesNotMatch(text, /git init/);
        else assert.match(text, steps);
      const dir = path.join(parent, 'films');
      assert.match(
        readFileSync(path.join(dir, 'README.md'), 'utf8'),
        /An endpoint is public where its path has a version/,
      );
      const config = readFileSync(
        path.join(dir, 'espalier.config.yaml'),
        'utf8',
      );
      return /^ {2}released: (.*)$/m.exec(config)?.[1];
    };
    assert.equal(released(), 'v*');
    assert.equal(released('--workspace'), 'films@*');
  });

  for (const manager of ['npm', 'pnpm'])
    for (const at of ['api', 'services/films/api'])
      test(`the image of ${at} in a workspace of ${manager} is built from its root`, (t) => {
        const top = mkdtempSync(path.join(tmpdir(), 'hono-init-'));
        t.after(() => {
          rmSync(top, { recursive: true, force: true });
        });
        const put = (file: string, text: string) => {
          writeFileSync(path.join(top, file), text);
        };
        put('package.json', JSON.stringify({ workspaces: [at] }));
        if (manager === 'pnpm') put('pnpm-workspace.yaml', `packages: [${at}]`);
        put(manager === 'pnpm' ? 'pnpm-lock.yaml' : 'package-lock.json', '');
        const inTop = (cwd: string, ...args: string[]) => {
          const { status, stdout, stderr } = spawnSync(
            process.execPath,
            [bin, ...args],
            { cwd, encoding: 'utf8', env: cleanEnv },
          );
          return { status, output: stdout + stderr };
        };
        const made = inTop(top, 'init', at, '--workspace', `--${manager}`);
        assert.equal(made.status, 0, made.output);
        assert.doesNotMatch(made.output, /No workspace/);
        const dir = path.join(top, at);
        const { scripts } = JSON.parse(
          readFileSync(path.join(dir, 'package.json'), 'utf8'),
        ) as { scripts: { image: string } };
        const folder = scripts.image.split(' ').at(-1) ?? '';
        assert.equal(path.resolve(dir, folder), top);

        symlinkSync(
          path.join(cinemaRoot, 'node_modules'),
          path.join(dir, 'node_modules'),
        );
        writeFileSync(path.join(top, '.gitignore'), 'node_modules\n');
        const user = ['-c', 'user.name=init', '-c', 'user.email=init@localhost'];
        for (const args of [
          ['init'],
          ['add', '--all'],
          [...user, 'commit', '--no-gpg-sign', '-m', 'Initial commit'],
        ]) {
          const git = spawnSync('git', args, { cwd: top, env: cleanEnv });
          assert.equal(git.status, 0, String(git.stderr));
        }
        const image = () => {
          const { output } = inTop(dir, 'lint');
          assert.doesNotMatch(output, /base_unreadable/);
          return output.split('\n').filter((line) => /It copies/.test(line));
        };
        assert.deepEqual(image(), []);
        const manifest = path.join(dir, 'package.json');
        writeFileSync(
          manifest,
          readFileSync(manifest, 'utf8').replace(` ${folder}"`, ' ."'),
        );
        assert.notDeepEqual(image(), []);
      });

  for (const manager of ['npm', 'pnpm'])
    test(`the locks job of a project of ${manager} runs, and fails on a committed change that needs approval`, (t) => {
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
      commit('A change that needs approval');
      const { status, output } = run(dir, 'sh', ...asked);
      assert.notEqual(status, 0);
      assert.match(
        output,
        /espalier\.config\.yaml changed, which needs approval/,
      );
    });
});
