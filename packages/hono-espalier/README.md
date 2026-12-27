# hono-espalier

A framework for HTTP APIs in TypeScript whose structure is checked, not just agreed on. [Hono](https://hono.dev) serves the API, [Zod](https://zod.dev) describes what it takes and answers, and [Espalier](https://www.npmjs.com/package/espalier) checks every file against the architecture. PostgreSQL, through [Kysely](https://kysely.dev), is optional.

- **An endpoint is a folder.** `src/routes/api/v1/notes/[note]/GET/` is `GET /api/v1/notes/{note}`.
- **One declaration does it all.** Its schemas read the request, write the answer, type the handler and make the OpenAPI description.
- **Released endpoints do not break by accident.** `lint` compares public endpoints with the last release.
- **The rules are the documentation.** `AGENTS.md` files are generated from them, for people and for coding agents.
- **Ready to run.** Request ids, logs, metrics, traces, health checks and a clean shutdown are in place.

## Start

You need Node 24.11.1 or later.

```sh
npx hono-espalier init my-api                     # no database
npx hono-espalier init my-api --postgres          # PostgreSQL, with a schema made elsewhere
npx hono-espalier init my-api --with-migrations   # PostgreSQL, with migrations in the project
```

Projects use pnpm; pass `--npm` for npm, and `--workspace` inside a monorepo. For a project that exists already, see [Adopting](https://github.com/racinette/hono-espalier/blob/main/docs/adopting.md).

## What an endpoint looks like

```ts
export const route = GET({
  summary: 'A note',
  description: 'The note of this number.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchNoteSchema },
  handle: async ({ db }, { params }) => {
    const note = await noteOf(db, params.note);
    return note === undefined
      ? reply(404, { error: 'noSuchNote', message: 'No note has this number.' })
      : reply(200, note);
  },
});
```

`params.note` is already a `bigint`, read by the schema. An answer that is not declared does not compile.

## Documentation

- [Getting started](https://github.com/racinette/hono-espalier/blob/main/docs/getting-started.md)
- [Concepts](https://github.com/racinette/hono-espalier/blob/main/docs/concepts.md)
- [All guides](https://github.com/racinette/hono-espalier/blob/main/docs/README.md): endpoints, middlewares, database, testing, releases, production
- [Command line](https://github.com/racinette/hono-espalier/blob/main/docs/reference/cli.md)
- [Package exports](https://github.com/racinette/hono-espalier/blob/main/docs/reference/api.md)
- [Example API](https://github.com/racinette/hono-espalier/tree/main/examples/cinema)

## License

MIT
