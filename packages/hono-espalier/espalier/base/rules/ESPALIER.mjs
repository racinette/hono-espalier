export const description = 'a statically governed HTTP API built on hono-espalier';
export const guidance = `An HTTP API: Hono serves it, Zod says what it takes and answers, and \`hono-espalier\` owns the runtime, CLI, presets, and base Espalier rules.

\`espalier/\` holds this project's own member declarations (such as its endpoints under \`espalier/src/routes/api/\`). ESLint keeps to types and the language.

## Commands

- \`verify\` runs every check and test; run it before handing work over.
- \`check\` runs what needs no external service. The commit hook runs it too, once \`hooks\` has installed it in the clone.
- \`lint\` checks the structure, and that nothing changed that needs approval (\`hono-espalier lint\`), and \`lint:code\` the code.
- \`architecture:unlock\` is a person's: it lets the next commit change what needs approval.
- \`guidance\` writes the \`AGENTS.md\` files from the Espalier tree. They are never edited.
- \`routes\` writes \`src/routes.gen.ts\` and \`openapi\` writes \`openapi.json\`, each after what it is generated from has changed. \`fmt\` formats the rest.
- \`serve\` runs the API. Each program reads where its services are from its file of \`envs/\`, \`envs/serve.env\`, which begins as a copy of \`envs/serve.env.example\`, and everything else from \`configs/local.json\`, or the file \`ENVIRONMENT\` names.
- \`build\` writes \`dist/\`, the JavaScript of \`src/\`, and \`image\` the image that runs it. \`build:wire\` writes \`dist/wire/\`, what a client imports: the schemas of the endpoints, with each \`.wire.ts\` in the place of the file it is beside and \`hono-espalier/schema\` rewritten to \`hono-espalier/wire\`.
  Everything else runs the TypeScript itself, by \`tsx\`. A file imports another by the name it has once built: \`./schema.js\` for \`schema.ts\`.
`;
