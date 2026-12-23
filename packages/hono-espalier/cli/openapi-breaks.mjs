/**
 * Lists what openapi.json breaks for callers compared to a git commit.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { breaksOf } from '../dist/tooling/breaks.js';

const root = process.cwd();
const [base, ...others] = process.argv.slice(2);
if (base === undefined || others.length > 0) {
  process.stderr.write('Usage: hono-espalier openapi-breaks <commit>\n');
  process.exit(2);
}

const before = execFileSync('git', ['show', `${base}:./openapi.json`], {
  cwd: root,
  encoding: 'utf8',
});
const breaks = breaksOf(
  JSON.parse(before),
  JSON.parse(readFileSync(path.join(root, 'openapi.json'), 'utf8')),
);
if (breaks.length > 0) {
  process.stderr.write(
    `openapi.json breaks, of what it was at ${base}:\n${breaks.map((each) => `  ${each}\n`).join('')}`,
  );
  process.exitCode = 1;
}
