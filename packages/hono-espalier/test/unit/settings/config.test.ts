import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { z } from 'zod';
import { configOf } from '../../../src/settings/config.js';

test('the settings of an environment are its file of configs/, as the schema reads it', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'configs'));
  writeFileSync(
    path.join(root, 'configs/test.json'),
    JSON.stringify({ logLevel: 'silent' }),
  );
  const some = z.looseObject({ logLevel: z.string() });
  assert.equal(configOf(some, 'test', root).logLevel, 'silent');
  assert.throws(
    () => configOf(some, 'nowhere', root),
    /There is no configs\/nowhere\.json\./,
  );
  assert.throws(
    () => configOf(z.strictObject({ logLevel: z.number() }), 'test', root),
    /configs\/test\.json is invalid:/,
  );
});
