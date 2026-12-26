export const description =
  'what a handler is given, and what the API is made of';
export const guidance = `
\`Context\` is what every handler is given first: \`log\` and a client of each service the API asks, by its
name (plus any persistence handle added by an extended layer). \`Dependencies\` is what a program makes and gives the API. A new client is a line
of \`Clients\`, and one of \`src/bin/shared/dependencies.ts\`, which makes it, and closes every one there is. A
handler has each without its \`close\`. \`Config\` and \`ServeEnv\` are what the schemas of \`config.ts\` and
\`envs/serve.ts\` read.
`;
