export const description = 'the endpoints, by their URL and method';
export const guidance = `
Folders are URL segments, \`[name]\` is a path parameter, and the leaf folder is the HTTP method (\`GET\`, \`POST\`, \`PUT\`, \`PATCH\`, \`DELETE\`).
Declare each endpoint under \`espalier/src/routes/api/.../ESPALIER.mjs\` with \`export const instanceOf = '[segment]+';\` and \`description\`,
then run \`npx espalier create 'src/routes/api/.../'\` and \`routes && openapi && guidance\`.
`;
