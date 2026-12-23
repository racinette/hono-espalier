import { importsOf, report, sourceOf } from '../../../../../analysis/source.mjs';

export const description = 'what several tests stand on';
export const guidance = `
It makes and reads; what is asserted is the test's, so it declares no test and imports no \`assert\`.
`;

/** What declares a test, of `node:test`; its hooks declare none. */
const DECLARING = ['describe', 'it', 'suite', 'test', '*'];

export async function lint(ctx) {
  for (const { node, from, names } of importsOf(await sourceOf(ctx))) {
    if (from === 'node:assert' || from === 'node:assert/strict')
      report(
        ctx,
        node,
        'support-asserts',
        'What is asserted is the test’s: give back what was made or read, and let the test compare it.',
      );
    if (from === 'node:test' && names.some((each) => DECLARING.includes(each)))
      report(
        ctx,
        node,
        'support-tests',
        'A test is declared in a test file: this is what tests stand on.',
      );
  }
}
