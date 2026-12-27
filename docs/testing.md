# Testing

Tests run on Node's own test runner, `node:test`.

| | Unit tests | Integration tests |
| --- | --- | --- |
| **In** | `test/unit/`, at the path of the file they test | `test/integration/` |
| **Of** | One file of `src/` | Several files together, or a real service |
| **Need** | Nothing | `db:up` |
| **Run with** | `pnpm run test` | `pnpm run test:integration` |

A new project without a database has no `test:integration` script. Add one if you need it.

To run one file:

```sh
node --import tsx --test test/unit/middlewares/uncached.test.ts
```

## What must be tested

`lint` reports these when they are missing:

- each endpoint, with a test for every status it declares, named for it: `test('404: where no film has the name', ...)`
- each middleware
- each endpoint or shared schema with code of its own: a codec, `.refine`, `.superRefine` or `.check`

Tests must assert something, and none may be left with `.only`, `.skip` or `.todo`. `pnpm run untested` lists other files that could have a test, and the command that makes each one:

```sh
pnpm exec espalier create 'test/unit/app.test.ts'
```

## Endpoints

A test calls the handler with a context and a request that is already read:

```ts
const given = await context();
const answer = await route.handle(
  given.context,
  asked({ params: { note: 1n } }),
);
assert.equal(answer.status, 200);
```

- `context()`, from `test/support/context.ts`, gives `context`, `db`, `dependencies` and `logged`, the warnings and errors that were logged. In a project with a database it is async, and each call starts with an empty database that has the whole schema.
- `asked({ ... })` makes the request. Give values as the schemas read them, such as `1n`, not `'1'`. A part that the handler needs and you leave out does not compile.

The handler is called alone, without its middlewares and without the server. If a middleware adds to its context, give that to `context`:

```ts
const given = await context({ caller: 'ann' });
```

### Clients

Give the methods the test needs, as plain functions:

```ts
const given = await context({
  reviews: { ratingOf: async () => ({ output: { stars: 4, reviews: 12 } }) },
});
```

Test the failure too, with `({ error: new Error('away') })`. If the handler calls something you did not give, the test fails and says which method it was.

## Middlewares

Call `run` with a context, a request and a `next` of your own:

```ts
const answer = await signedIn.run(
  given.context,
  arrived({ headers: { Authorization: 'Bearer nobody' } }),
  () => assert.fail('It was let on.'),
);
assert.ok('body' in answer);
assert.equal(answer.status, 401);
```

What `next` returns is an answer as it is sent: `{ status, headers, text }`. For a middleware with `decoded: true`, use `decoded({ params, query })` instead of `arrived`.

## Integration tests

Use these for what a unit test cannot show: requests over HTTP in turn, two requests at once, or a service that goes away. Each file makes a database of its own, and drops it:

```ts
const own = await testDatabase();
try {
  // own.db is a connection, own.url its address
} finally {
  await own.drop();
}
```

To ask the whole API without a port, use Hono's `request`:

```ts
const response = await api(dependencies).request('/api/v1/notes/1');
```

`proxyTo(url)`, from `hono-espalier/testing`, puts a proxy in front of a service so that a test can cut it off (`shut`), stall it (`freeze`) or lose one answer (`loseAnswerTo`). The example uses it in [`outage.test.ts`](../examples/cinema/test/integration/outage.test.ts).
