/** What a deployed API imports of the package, where the development packages are not installed. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, test } from 'node:test';

const root = path.resolve(import.meta.dirname, '../..');

describe('hono-espalier/postgres', () => {
  test('loads without the packages that only read the schema', () => {
    const script = `
      import { registerHooks } from 'node:module';
      registerHooks({
        resolve(name, context, next) {
          if (/^(kysely-codegen|pgsql-parser|@electric-sql\\/pglite)$/.test(name))
            throw new Error(name + ' is not installed.');
          return next(name, context);
        },
      });
      const { connect } = await import('./src/entries/postgres.ts');
      console.log(typeof connect);
    `;
    const { stdout, stderr } = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '--eval', script],
      { cwd: root, encoding: 'utf8' },
    );
    assert.equal(stdout.trim(), 'function', stderr);
  });
});
