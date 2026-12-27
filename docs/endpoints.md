# Endpoints

## Add, move and delete

```sh
pnpm exec hono-espalier endpoint 'GET /api/v1/films/{film}' 'a film, by its name'
```

This writes the declaration, the files and a test, each with `TODO`s to fill in. In a project with a database that includes `queries.ts`; delete it if the endpoint asks the database nothing. Add `--with types.ts` for that file too.

Every endpoint is under `/api/`. Parts of the path are lower case with dashes, and parameters are camelCase, in braces. A path with a version, such as `/api/v1/`, is public and [may not break once released](releases.md#public-endpoints).

To move or delete an endpoint, do the same to its three places: the folder in `src/routes/`, its declaration in `espalier/src/routes/` and its test in `test/unit/routes/`. In `espalier/`, the folder of a parameter has quotes in its name: `'[film]'`. Then run:

```sh
pnpm run routes && pnpm run openapi && pnpm run guidance
```

## The declaration

```ts
export const route = GET({
  summary: 'A film',
  description: 'The film of this name, and when it is shown next.',
  params: paramsSchema,
  query: querySchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema },
  handle: async ({ db, log }, { params, query, signal }) => reply(200, ...),
});
```

| Field | GET | POST | PUT, PATCH | DELETE |
| --- | --- | --- | --- | --- |
| `summary`, `description`, `answers`, `handle` | required | required | required | required |
| `params` | where the path has any | same | same | same |
| `query` | optional | – | – | – |
| `body` | – | optional | required | – |

`GET` and the others come from `src/methods.ts`, which says [what they are behind](middlewares.md).

The handler gets two arguments:

1. **The context**: `log`, `db` where there is a database, each [client](services-and-settings.md), and what the middlewares add.
2. **The request**: `params`, and `query` or `body` where the method has them, all read by their schemas. `signal` aborts when the caller is gone.

It returns `reply(status, body, headers?)`. The body is what the schema holds, so give a `Date` where the schema is a date codec. A status with no body is declared with `null`: `answers: { 204: null }`, then `reply(204, null)`.

## Schemas

The names are the same in every endpoint: `paramsSchema`, `querySchema`, `bodySchema` and `answerSchema`. The rules ask for a few things:

- End each exported schema in `satisfies JsonSchema`, or `satisfies UrlSchema` for parameters and queries. It then does not compile if it has no form in JSON or in a URL.
- Give each field and object a `.describe(...)`. It becomes the documentation in OpenAPI.
- Use `z.strictObject` for bodies and queries, so an unknown field is refused.
- Convert with `z.codec`, never `.transform`, `z.preprocess` or `z.coerce`. Schemas write answers as well as read requests, so they must work both ways.
- Give nested objects a constant of their own.

### Queries

```ts
export const querySchema = z
  .strictObject({
    limit: wholeNumber({ min: 1, max: 100 })
      .default(24)
      .describe('The most films of the page.'),
  })
  .describe('Which page it is.') satisfies UrlSchema;
```

`wholeNumber`, from `hono-espalier/schema`, reads digits as a number and refuses anything else. A name that is given twice, `?limit=1&limit=2`, is refused with a 400.

For lists, page by where the last page ended rather than by an offset. The cinema example does so in [`films/GET`](../examples/cinema/src/routes/api/films/GET), with a cursor schema you can copy.

### Values JSON does not have

Dates, bigints and database domains each have a codec in `src/shared/schemas/stored.ts`, and its JSON form in `stored.wire.ts` beside it. The split lets [clients](client-schemas.md) use the JSON form alone.

## Errors

An error is an answer like any other. Declare its schema and reply with it:

```ts
export const filmTakenSchema = errorNamed(
  'filmTaken',
  'Another film has the name.',
) satisfies JsonSchema;
```

```ts
answers: { 201: answerSchema, 409: filmTakenSchema },
...
return reply(409, { error: 'filmTaken', message: 'Another film has this name.' });
```

`errorNamed` is in the project's own `src/shared/schemas/errors.ts`. For several errors of one status, use `z.discriminatedUnion('error', [...])`.

The server answers these by itself, as `src/app.ts` words them. Do not declare them in an endpoint for the same purpose:

| Status | `error` | When |
| --- | --- | --- |
| 400 | `badRequest` | The parameters, query or body do not read |
| 404 | `notFound` | No endpoint has the path |
| 405 | `otherMethod` | The path does not have the method; `Allow` lists those it has |
| 413 | `tooLarge` | The body is over `http.mostBodyBytes` |
| 415 | `otherType` | The body is not of a type the endpoint takes |
| 500 | `internal` | Something was thrown; it is logged, and nothing of it is sent |

A handler may throw only where the same file catches it. Anything unexpected becomes a 500.

## Caching and canonical URLs

- A GET is answered with an `ETag`, and with a 304 when the caller already has that answer.
- The `uncached` middleware of a new project adds `Cache-Control: no-store` unless the handler set the header: `reply(200, body, { 'Cache-Control': 'max-age=60' })`.
- When a schema reads a parameter in several spellings, a GET redirects (301) to the one the schema writes. If film names are held in lower case, `/api/films/Solaris` moves to `/api/films/solaris`.

## Files and other bodies

For an upload, declare the types and the size with `streamed`:

```ts
export const bodySchema = streamed({
  types: ['image/jpeg', 'image/png'],
  mostBytes: 5_000_000,
});
```

The handler gets `body.type` and `body.stream`. Nothing is held in memory, and nothing has checked that the bytes are what the type says. The limit is this one, not `http.mostBodyBytes`.

For a download, declare `streaming` and reply with the same two parts:

```ts
answers: { 200: streaming(['image/jpeg', 'image/png']) },
...
return reply(200, { type, stream });
```

A streamed answer has no `ETag` unless the handler sets one. See [`poster/PUT`](../examples/cinema/src/routes/api/films/[film]/poster/PUT) and [`poster/GET`](../examples/cinema/src/routes/api/films/[film]/poster/GET).

## Server-sent events

Declare the data of an event, and reply with an async generator:

```ts
answers: { 200: events(seatsSchema) },
handle: async ({ db }, { params, signal }) =>
  reply(200, seatsAs(db, params.screening, signal)),
```

```ts
async function* seatsAs(db: Db, screening: bigint, signal: AbortSignal) {
  while (!signal.aborted) {
    yield { data: { seats: await seatsOf(db, screening) } };
    await somethingChanged(signal);
  }
}
```

Each item is `{ data }`, with `event` and `id` where you want them. While there is nothing to send, a comment goes out every 15 seconds to keep the connection open; `events(schema, { quietMs })` changes that. The answer ends when the generator does, when the listener leaves, or when the program stops. Whatever the generator waits for should stop on `signal`. See [`seats/GET`](../examples/cinema/src/routes/api/films/[film]/screenings/[screening]/seats/GET).
