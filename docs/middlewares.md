# Middlewares

A middleware runs before an endpoint and sees its answer after. It can answer by itself, add to the handler's context, take things out of it, or change headers. All of that is in its types, so an endpoint behind it knows exactly what it has.

## Write one

One file in `src/middlewares/`, with one export of the same name. This one lets on callers with a known key (`callerOf` stands for however you look a key up):

```ts
import { middleware, reply } from 'hono-espalier/http';
import type { JsonSchema, Next } from 'hono-espalier/http';
import { errorNamed } from '#src/shared/schemas/errors.js';
import type { Context } from '#src/types.js';

const unauthorizedSchema = errorNamed(
  'unauthorized',
  'The request has no key, or one nobody has.',
) satisfies JsonSchema;

export const signedIn = middleware({
  answers: { 401: unauthorizedSchema },
  security: { key: { type: 'http', scheme: 'bearer' } },
  run: async (
    { db }: Pick<Context, 'db'>,
    { headers },
    next: Next<{ readonly caller: string }>,
  ) => {
    const caller = await callerOf(db, headers.get('Authorization'));
    return caller === undefined
      ? reply(401, { error: 'unauthorized', message: 'Send a key.' })
      : next({ caller });
  },
});
```

| Field | |
| --- | --- |
| `answers` | Every status it answers with by itself, with its schema; `{}` for none |
| `run` | Given the context, the request and `next` |
| `removes` | What handlers behind it no longer have: `{ db: true }` |
| `security` | How a caller identifies themselves, for the OpenAPI description. It checks nothing |
| `headers` | Other request headers it reads, each with a description. Browsers on other origins may then send them |
| `decoded` | `true` to have the parameters read first; see [below](#read-parameters-in-a-middleware) |

The types of `run`'s parameters matter. The first says what it needs of the context, and `Next<...>` says what it adds.

The request has `method`, `url`, `headers`, `path`, `params` (as text), `address` and `body()`. `address` is the caller's address, taken from `X-Forwarded-For` when `http.proxies` says there are proxies in front. `body()` gives the raw bytes, for checking a signature, for example. It gives `null` when the body is too long or the endpoint reads it as a stream.

To change the answer, wait for it:

```ts
const answer = await next();
return { ...answer, headers: { ...answer.headers, 'X-Own': 'yes' } };
```

## Put endpoints behind it

`src/methods.ts` makes the sets of methods that endpoints are declared with. Each `through` goes one step further in:

```ts
export const open = methods<Context>().through(uncached);

export const { GET } = open;
export const { POST, PUT, PATCH, DELETE } = open.through(signedIn);
```

Every `POST` handler now has `caller` in its context, and every `POST` has a 401 in its description. An endpoint that should be behind something else uses a set by name:

```ts
import { open } from '#src/methods.js';

export const route = open.POST({ ... });
```

Two rules about statuses:

- An endpoint cannot declare a status that a middleware in front of it answers with. The server refuses to start.
- Two middlewares of one set can share a status only if they share its schema.

## Read parameters in a middleware

By default nothing is read before a middleware runs. With `decoded: true` the server first reads the path and query by the endpoint's schemas, and answers 400 if they do not read. `run` says which of them it needs:

```ts
export const memberOfTeam = middleware({
  decoded: true,
  answers: { 403: notAMemberSchema },
  run: async (
    { db, caller }: Pick<Context, 'db'> & { readonly caller: string },
    { params }: Decoded<{ readonly team: bigint }>,
    next: Next,
  ) => ...,
});
```

Every endpoint behind it must then have a `team` parameter that reads as a `bigint`, or it does not compile.

## Hold a transaction

Something held around `next` is held for the whole request. A transaction middleware takes `db` away and gives `tx`, so a handler cannot use the wrong one by accident:

```ts
removes: { db: true },
run: async ({ db }: Pick<Context, 'db'>, _, next: Next<{ readonly tx: Db }>) => {
  const tx = await db.startTransaction().execute();
  ...
```

Copy the whole of it from the example, which also handles failure and work to do after the commit.

## Examples to copy

These are in [`examples/cinema/src/middlewares`](../examples/cinema/src/middlewares):

| Middleware | What it does |
| --- | --- |
| `signedIn` | Bearer keys, kept as hashes in the database and cached |
| `limited` | A rate limit, by address or by caller |
| `keyed` | Reads `Idempotency-Key`, so a repeated request is done once |
| `inTransaction` | One transaction for the request, undone when the answer is 400 or above |
| `inSnapshot` | A read-only snapshot, so several reads agree |
| `alone` | One request to a URL at a time, across processes |
| `uncached` | `Cache-Control: no-store` by default |

Every middleware needs a [unit test](testing.md#middlewares).
