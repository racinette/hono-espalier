/**
 * Lists files of src/ that have no unit test, each with the command that makes it.
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

const hasCode = (file) =>
  /\.(codec|refine|superRefine|check)\(/.test(
    readFileSync(path.join(root, file), 'utf8'),
  );

const WITHOUT = [
  ['are generated', (file) => file.endsWith('.gen.ts')],
  ['declare types alone', (file) => path.basename(file) === 'types.ts'],
  [
    'are run by their endpoint’s route.test.ts',
    (file) => /^src\/routes\/.*\/queries\.ts$/.test(file),
  ],
  [
    'only declare, which zod holds',
    (file) =>
      /^src\/(routes\/.*\/schema|shared\/schemas\/[^/]+|clients\/[^/]+\/schema|config|envs\/[^/]+)\.ts$/.test(
        file,
      ) && !hasCode(file),
  ],
  [
    'ask a service, and are tested in test/integration/',
    (file) => /^src\/(bin\/.*|clients\/[^/]+\/client)\.ts$/.test(file),
  ],
];

const testOf = (file) =>
  `test/unit/${file.slice('src/'.length, -'.ts'.length)}.test.ts`;

const files = globSync('src/**/*.ts', { cwd: root }).sort();
const untested = files.filter(
  (file) =>
    !existsSync(path.join(root, testOf(file))) &&
    !WITHOUT.some(([, is]) => is(file)),
);

const lines = untested.map(
  (file) => `  ${file}\n    npx espalier create '${testOf(file)}'`,
);
const reasons = WITHOUT.map(([why, is]) => {
  const such = files.filter(is).length;
  return `  ${String(such).padStart(3)} ${why}`;
});
process.stdout.write(
  `${
    untested.length === 0
      ? 'Every file of src/ that can have a unit test has one.'
      : `${untested.length} of src/ without a unit test:\n\n${lines.join('\n')}`
  }\n\nLeft out:\n${reasons.join('\n')}\n`,
);
