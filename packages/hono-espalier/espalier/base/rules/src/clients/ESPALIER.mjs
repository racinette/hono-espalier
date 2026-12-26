export const description = 'the other services the API asks';
export const guidance = `
One folder per external service (HTTP API, cache, object store, etc.), with \`client.ts\`, \`schema.ts\`, and \`types.ts\`.
Add its settings to \`src/config.ts\` and \`configs/*.json\`, its address/secret to \`src/envs/\` and \`envs/*.env.example\`,
its type to \`Clients\` in \`src/types.ts\`, and its constructor/close to \`src/bin/shared/dependencies.ts\`.
`;
