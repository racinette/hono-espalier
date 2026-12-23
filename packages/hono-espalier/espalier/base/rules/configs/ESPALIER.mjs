export const description = 'the settings of each environment';
export const guidance = `
One file for each environment the program runs in, named for it: \`local.json\`, \`production.json\` and \`test.json\`.
\`ENVIRONMENT\` says which one, \`local\` where it is not set. None of it is secret. Every file is read against
\`src/config.ts\`, so a missing or misspelt setting is found before anything runs.
`;
