export const description = 'the tests';
export const guidance = `
A unit test is of one file of \`src/\`, at that file's own path under \`unit/\`, and needs no external service.
An integration test is of several files together, or of a service as it is.

Every endpoint has a unit test, \`route.test.ts\`, which asserts each status it declares, and so has every
middleware and every schema with a codec or a check of its own. \`untested\` lists the other files of \`src/\`
that have none.

Every test runs each time and asserts: none is left out with \`.only\`, \`.skip\` or \`.todo\`.
`;
