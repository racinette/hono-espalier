export const description = 'the endpoints, by their URL and method';
export const guidance = `
Folders are URL segments, \`[name]\` is a path parameter, and the leaf folder is the HTTP method (\`GET\`, \`POST\`, \`PUT\`, \`PATCH\`, \`DELETE\`).
\`npx hono-espalier endpoint 'GET /api/v1/films/{film}' 'a film, by its name'\` adds one: its declaration
\`espalier/src/routes/api/.../ESPALIER.mjs\`, with \`export const instanceOf = '[segment]+';\` and \`description\`, its files and
its test to fill in, and what is generated of it. After an endpoint is moved or taken out, by hand, run
\`routes && openapi && guidance\`.

An endpoint is public where its path has a version, a folder such as \`v1\` in \`src/routes/api/v1/films/GET/\`. Once released
it has callers: it may grow and not break, and moving it out of its version takes it away from them. What has to break
goes in the next version, \`v2\`, beside it. An endpoint without a version is private, for callers that change together with
the API, and may change freely.
`;
