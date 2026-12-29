/** `hono-espalier adopt` and `hono-espalier endpoint`: what each adds to a project that is there. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const installed = path.resolve(pkgRoot, '../../examples/cinema/node_modules');
const bin = path.join(pkgRoot, 'cli/bin.mjs');
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(GIT_|NODE_TEST_CONTEXT$)/.test(name),
  ),
);

function folder(t: TestContext): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'hono-adopt-test-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

const run = (cwd: string, command: string, ...args: string[]) => {
  const { status, stdout, stderr } = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: cleanEnv,
  });
  return { status, output: stdout + stderr };
};
const cli = (cwd: string, ...args: string[]) =>
  run(cwd, process.execPath, bin, ...args);
const passes = (result: { status: number | null; output: string }) => {
  assert.equal(result.status, 0, result.output);
  return result.output;
};

/** A repository with these files, in the folder of the project or, with `at`, in one of a workspace. */
function project(t: TestContext, files: Record<string, string>, at = '.') {
  const repository = folder(t);
  passes(run(repository, 'git', 'init'));
  const dir = path.join(repository, at);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

/** Every file of a folder, with its text. */
const all = (dir: string) =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => !/\/(\.git|node_modules)\//.test(file))
      .map((file) => [path.relative(dir, file), readFileSync(file, 'utf8')]),
  );
const manifestOf = (dir: string) =>
  JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as Record<
    string,
    Record<string, string> | undefined
  >;

describe('hono-espalier adopt', () => {
  test('adds what is missing, changes nothing that is there, and adds nothing the second time', (t) => {
    const own = {
      'package.json': `${JSON.stringify(
        {
          name: 'old-api',
          scripts: { lint: 'eslint .', start: 'node index.js' },
          dependencies: { hono: '4.0.0', zod: '^4.0.0' },
        },
        null,
        4,
      )}\n`,
      'package-lock.json': '{}\n',
      'tsconfig.json': '{ "compilerOptions": {} }\n',
      '.gitignore': 'node_modules\n',
      'index.js': 'module.exports = 1;\n',
      'src/index.ts': 'export {};\n',
    };
    const dir = project(t, own);

    const planned = passes(cli(dir, 'adopt', '--dry-run'));
    assert.deepEqual(all(dir), own);
    assert.match(
      planned,
      /^old-api: hono-espalier\/espalier, by package\.json/,
    );
    assert.match(
      planned,
      /--- tsconfig\.json\n[^]*\+.*hono-espalier\/tsconfig/,
    );

    const said = passes(cli(dir, 'adopt'));
    const now = all(dir);
    for (const [file, text] of Object.entries(own))
      if (file !== 'package.json') assert.equal(now[file], text, file);
    for (const file of [
      'espalier.config.yaml',
      'espalier/ESPALIER.mjs',
      'espalier/tsconfig.json.mjs',
      'espalier/.githooks/pre-commit.mjs',
      'eslint.config.js',
      '.github/workflows/verify.yml',
    ])
      assert.ok(file in now, file);
    assert.ok(statSync(path.join(dir, '.githooks/pre-commit')).mode & 0o100);
    assert.match(said, /lacks[^]*\.gitignore\n +tsconfig\.json/);

    const { type, scripts, dependencies } = manifestOf(dir);
    assert.equal(type, undefined);
    assert.match(said, /type is undefined, and "module" is needed/);
    assert.equal(scripts?.lint, 'eslint .');
    assert.match(said, /scripts lint is "eslint \."/);
    assert.equal(scripts.start, 'node index.js');
    assert.match(scripts.check ?? '', /^npm run routes:check/);
    assert.equal(dependencies?.zod, '^4.0.0');
    assert.ok(dependencies['hono-espalier']);
    assert.match(now['package.json'] ?? '', /^ {4}"name"/m);

    passes(cli(dir, 'adopt'));
    assert.deepEqual(all(dir), now);
  });

  test('tells what the project is by what it has, and takes a flag over it', (t) => {
    const manifest = (more: object) =>
      JSON.stringify({ name: 'films', type: 'module', ...more });
    const goose = '-- +goose Up\nSELECT 1;\n\n-- +goose Down\nSELECT 1;\n';
    const pg = { dependencies: { pg: '8.0.0' } };
    const plain = { 'package-lock.json': '{}', 'package.json': manifest(pg) };
    const said = (dir: string, ...flags: string[]) =>
      passes(cli(dir, 'adopt', '--dry-run', ...flags)).split('\n')[0] ?? '';

    assert.match(said(project(t, plain)), /espalier\/postgres, by pg; npm\.$/);
    const migrating = project(t, {
      'pnpm-lock.yaml': '',
      'package.json': manifest(pg),
      'migrations/00001_films.sql': goose,
    });
    assert.match(
      said(migrating),
      /espalier\/postgres-migrations, by pg, and the goose migrations of migrations\/; pnpm\.$/,
    );
    assert.match(
      said(migrating, '--http', '--npm'),
      /hono-espalier\/espalier, by --http; npm\.$/,
    );
    const other = project(t, {
      ...plain,
      'migrations/1.sql': 'SELECT 1;\n',
    });
    assert.match(said(other), /espalier\/postgres, by pg; npm\.$/);

    const inside = project(
      t,
      { 'package.json': manifest({}) },
      'services/films',
    );
    const top = path.join(inside, '../..');
    writeFileSync(path.join(top, 'package.json'), '{}');
    writeFileSync(path.join(top, 'pnpm-lock.yaml'), '');
    assert.match(said(inside), /; pnpm, in a workspace\.$/);
    passes(cli(inside, 'adopt'));
    assert.equal(existsSync(path.join(inside, '.githooks')), false);
    assert.match(
      readFileSync(path.join(inside, 'espalier.config.yaml'), 'utf8'),
      /released: films@\*/,
    );

    const unknown = project(t, { 'package.json': manifest({}) });
    const { status, output } = cli(unknown, 'adopt');
    assert.equal(status, 2);
    assert.match(output, /name it, --npm or --pnpm/);
    assert.equal(cli(folder(t), 'adopt').status, 2);
  });

  test('finds all of the set-up in a new project, and adds a protection that is gone', (t) => {
    const dir = path.join(folder(t), 'films');
    passes(cli(path.dirname(dir), 'init', 'films', '--with-migrations'));
    passes(run(dir, 'git', 'init'));
    writeFileSync(path.join(dir, 'pnpm-lock.yaml'), '');
    symlinkSync(installed, path.join(dir, 'node_modules'));
    assert.match(
      passes(cli(dir, 'adopt', '--dry-run')),
      /postgres-migrations, by espalier\.config\.yaml; pnpm\.\n\nIt has all/,
    );
    const lost = path.join(dir, 'espalier/tsconfig.json.mjs');
    rmSync(lost);
    assert.match(
      passes(cli(dir, 'adopt')),
      /Wrote:\n {2}espalier\/tsconfig\.json\.mjs\n\n/,
    );
    assert.match(readFileSync(lost, 'utf8'), /files: true/);
  });
});

describe('hono-espalier endpoint', () => {
  for (const flags of [[], ['--with-migrations']])
    test(`adds an endpoint that the rules accept, ${flags.join(' ') || 'with no database'}`, (t) => {
      const dir = path.join(folder(t), 'films');
      passes(cli(path.dirname(dir), 'init', 'films', ...flags));
      writeFileSync(path.join(dir, 'pnpm-lock.yaml'), '');
      symlinkSync(installed, path.join(dir, 'node_modules'));
      passes(cli(dir, 'openapi'));
      for (const method of ['GET', 'POST', 'PATCH', 'DELETE'])
        passes(
          cli(
            dir,
            'endpoint',
            `${method} /api/v1/films/{film}`,
            "a film's own",
          ),
        );
      const at = "api/v1/films/'[film]'/GET/ESPALIER.mjs";
      assert.equal(
        readFileSync(path.join(dir, 'espalier/src/routes', at), 'utf8'),
        `export const instanceOf = '[segment]+';\nexport const description = "a film's own";\n`,
      );
      passes(cli(dir, 'routes', '--check'));
      passes(cli(dir, 'openapi', '--check'));
      passes(run(dir, 'node_modules/.bin/espalier', 'lint'));
      passes(run(dir, 'node_modules/.bin/espalier', 'build', '--check'));
      const { paths } = JSON.parse(
        readFileSync(path.join(dir, 'openapi.json'), 'utf8'),
      ) as { paths: Record<string, object> };
      assert.deepEqual(
        Object.keys(paths['/api/v1/films/{film}'] ?? {}).sort(),
        ['delete', 'get', 'patch', 'post'],
      );

      // What cannot be made leaves nothing.
      const before = all(dir);
      for (const [asked, why] of [
        [['GET /api/v1/films/{film}'], /is there already/],
        [['GET /films'], /is under \/api\//],
        [['FETCH /api/films'], /is no method/],
        [['GET /api/Films'], /is a part of the URL/],
        [['GET /api/../../films'], /is a part of the URL/],
        [['GET /api/rooms', '--with', 'nothing.ts'], /Nothing was made/],
      ] as const) {
        const { status, output } = cli(dir, 'endpoint', ...asked);
        assert.equal(status, 2, output);
        assert.match(output, why);
      }
      assert.deepEqual(all(dir), before);
    });
});
