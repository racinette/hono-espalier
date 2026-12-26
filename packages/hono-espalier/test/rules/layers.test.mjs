/** Each layer by its rules alone, from its own folder, as espalier checks what others extend. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const bin = path.join(pkgRoot, 'node_modules/.bin/espalier');

for (const layer of await readdir(path.join(pkgRoot, 'espalier')))
  test(`the layer ${layer} holds by itself`, () => {
    const { status, stdout, stderr } = spawnSync(
      bin,
      ['lint', 'rules', 'espalier.config.yaml'],
      { cwd: path.join(pkgRoot, 'espalier', layer), encoding: 'utf8' },
    );
    assert.equal(status, 0, stdout + stderr);
  });
