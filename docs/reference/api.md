# Package exports

There is no plain `hono-espalier` import. Each part has a path of its own. The source has a comment on every export, which your editor shows.

| Path | For |
| --- | --- |
| [`/http`](#hono-espalierhttp) | Endpoints, middlewares, the server |
| [`/schema`](#hono-espalierschema) | Schema helpers |
| [`/wire`](#hono-espalierwire) | The same, for clients |
| [`/clients`](#hono-espalierclients) | Clients of other services |
| [`/settings`](#hono-espaliersettings) | Settings and environment |
| [`/programs`](#hono-espalierprograms) | Logs, metrics, traces, shutdown |
| [`/postgres`](#hono-espalierpostgres) | The database |
| [`/testing`](#hono-espaliertesting), [`/testing/postgres`](#hono-espaliertestingpostgres) | Tests |
| [`/eslint`](#presets), [`/tsconfig.json`](#presets), [`/espalier`](#presets) | Presets |

## `hono-espalier/http`

| Export | |
| --- | --- |
| `methods<Context>()` | The functions `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, and `through(middleware)` for a set behind it. See [Middlewares](../middlewares.md#put-endpoints-behind-it) |
| `middleware({ ... })` | Declares a [middleware](../middlewares.md) |
| `reply(status, body, headers?)` | An answer |
| `server({ ... })` | The server, an `OpenAPIHono`; used once, in `src/app.ts` |
| `answering(answers, read)` | Declares an error the server answers with by itself; used in `src/app.ts` |

`server` also serves `/api/openapi.json` and `/api/docs`. Its options:

| Option | |
| --- | --- |
| `info` | `title`, `version` and `description` of the API |
| `routes` | The table of `src/routes.gen.ts` |
| `given` | The context of every handler |
| `mostBytes` | The longest JSON body |
| `unreadable`, `tooLarge`, `otherType`, `otherMethod`, `unknownPath`, `thrown` | The answers to a 400, 413, 415, 405, 404 and 500, each made with `answering` |
| `headers` | The API's own answer headers, which browsers on other origins may read |
| `log` | Has `info` and `error` |
| `proxies` | Optional; how many are in front. 0 by default |
| `origins` | Optional; who may call from a browser. `*` by default |
| `stopped` | Optional; an `AbortSignal` that ends event streams when the program stops |
| `answered` | Optional; told of each request once it is answered |

Lower-level functions, which a project rarely needs: `describe`, `canonicalUrl`, `bodyOf`, `bytesOf`, `jsonOf`, `textOf`, `sending`, `bounded`, `isEvents`, `isStreamed`, `isStreaming`. The helpers of `/schema` are exported here too.

Types: `Next`, `Arrived`, `Decoded`, `Sent`, `Reply`, `Asked`, `Answers`, `Headers`, `Scheme`, `Routes`, `Endpoint`, `Middleware`, `Method`, `Declaration`, `With` and others.

## `hono-espalier/schema`

Safe to use in a browser.

| Export | |
| --- | --- |
| `wholeNumber({ min, max })` | A whole number in a URL |
| `streamed({ types, mostBytes })` | A request body that is not JSON |
| `streaming(types)` | An answer that is not JSON |
| `events(schema, { quietMs? })` | An answer of server-sent events |

Types: `JsonSchema`, `UrlSchema`, `Json`, `Stream`, `Streamed`, `Streaming`, `Event`, `Events`.

## `hono-espalier/wire`

The same exports as `/schema`. `build:wire` rewrites imports to it. Do not import it in the API.

## `hono-espalier/clients`

| Export | |
| --- | --- |
| `method({ output, run, streams? })` | A client's method, which gives `{ output }` or `{ error }` and never throws. See [Clients](../services-and-settings.md#clients-of-other-services) |

Types: `ClientMethod<Input, Output>`, `Streams<Output>`.

## `hono-espalier/settings`

| Export | |
| --- | --- |
| `configOf(schema, environment, root?)` | Reads `configs/<environment>.json`; throws when it is missing or invalid |
| `envOf(schema, process.env)` | Reads environment variables; throws when they are invalid |
| `environmentSchema` | The schema of `ENVIRONMENT`, `local` by default |

## `hono-espalier/programs`

| Export | |
| --- | --- |
| `logger(level, service?)` | A [pino](https://getpino.io) logger that adds the ids of the request and the trace |
| `metrics()` | `answered`, `counted`, `text` and `serve`, for Prometheus |
| `tracing(service)` | Starts OpenTelemetry; returns what sends the rest and ends it. Call it before anything else is imported |
| `crashing(log)` | Logs an uncaught error and exits |
| `stopping(log)` | An `AbortSignal` for `SIGINT` and `SIGTERM`; exits after 5 seconds |
| `closeAll(open, log)` | Closes everything, and logs what does not close |
| `routed(request)` | Names the current span for its route |
| `requestId()`, `traceId()` | The current ids, or `undefined` |
| `underId(given, answer)` | Runs a function under a request id |
| `PROBES` | The paths of the health checks |

Types: `Answered`, `Metrics`.

## `hono-espalier/postgres`

Needs the optional peer packages: `kysely` and `pg`, `pgsql-parser` for the schema, and `kysely-codegen` for the types. `init` installs those a project needs.

| Export | |
| --- | --- |
| `connect<DB>(url, { log, max?, longestSilenceMs?, counted? })` | A Kysely connection; `max` is 4 by default |
| `ways` | The "up" part of a migration: `goose`, `dbmate`, `nodePgMigrate` |
| `schemaOf(source, engine, root?)` | The SQL of the whole schema |
| `filesOf(source, root?)` | The migrations, in order |
| `engineOf(source)` | `'pglite'` or `'postgres'` |
| `typesOf(db, tables)` | The TypeScript that `db:types` writes |

Types: `Source`, `Statement`, `Ast`, `Engine`, `Database`, `Db`, `Pool`, `Opening`, `Starting`, `Held`.

## `hono-espalier/testing`

| Export | |
| --- | --- |
| `asked(parts?)` | A request for a handler |
| `arrived(parts?)` | A request for a middleware |
| `decoded(parts?)` | A request for a middleware with `decoded: true` |
| `withClients(given)` | A context in which a client that was not given throws when it is called |
| `captureLog(level?)` | `{ log, logged }`; records from `warn` up by default |
| `proxyTo(url)` | A TCP proxy that a test can cut off |

Types: `LogLine`, `Proxy`.

## `hono-espalier/testing/postgres`

| Export | |
| --- | --- |
| `createUnitDatabase(source, { adminUrl })` | A function that gives an empty database with the schema, for unit tests |
| `createTestDatabase(source, { adminUrl, empty? })` | A new database on a server: `{ url, db, admin, drop }` |
| `createServerRunner`, `asAdmin`, `start`, `migrated`, `migratedDatabase` | What those are made of |

Types: `TestDatabase`, `ServerRunner`.

## Presets

| Path | |
| --- | --- |
| `hono-espalier/eslint` | `defineEslintConfig({ tsconfigRootDir, postgres? })` |
| `hono-espalier/tsconfig.json` | Strict compiler options, to extend |
| `hono-espalier/espalier` | The [rule tree](../concepts.md#rule-trees) without a database |
| `hono-espalier/espalier/postgres` | With PostgreSQL |
| `hono-espalier/espalier/postgres-migrations` | With PostgreSQL and migrations |
| `hono-espalier/espalier/base`, `.../postgres-base` | To build your own tree on |
