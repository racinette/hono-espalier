# hono-espalier

Statically governed HTTP API framework built on Hono, Zod, and [Espalier](https://www.npmjs.com/package/espalier), with optional PostgreSQL/Kysely layering.

## Scaffolding a new API

```sh
npx hono-espalier init my-api                       # pure HTTP API (no database assumed)
npx hono-espalier init my-api --postgres            # PostgreSQL + Kysely (external schema)
npx hono-espalier init my-api --with-migrations     # PostgreSQL + Kysely + local goose migrations
```

Pass `--npm` or `--pnpm` (default: `--pnpm`), and `--workspace` when scaffolding inside an existing monorepo.

## Subpath exports

- `hono-espalier/http` — `server`, `answering`, `methods`, `middleware`, `reply`, `canonical`, `describe`, HTTP types
- `hono-espalier/schema` — browser-safe schema primitives (`cursorOf`, `wholeNumber`, `streamed`, `streaming`, `events`, `JsonSchema`, `UrlSchema`)
- `hono-espalier/wire` — wire counterpart for client bundles (`build:wire` rewrites `/schema` to `/wire`)
- `hono-espalier/clients` — `method`, `ClientMethod`, `ClientResult`
- `hono-espalier/programs` — `logger`, `metrics`, `crashing`, `stopping`, `closeAll`, `tracing`, `routed`, `traceId`, `requestId`, `PROBES`
- `hono-espalier/settings` — `configOf`, `envOf`, `environmentSchema`
- `hono-espalier/postgres` — optional Kysely/PostgreSQL helpers (`connect`, `page`, `Db`, `Pool`, `Source`, `ways`, `filesOf`, `schemaOf`, `engineOf`)
- `hono-espalier/testing` — unit/integration test helpers (`asked`, `arrived`, `decoded`, `withClients`, `proxyTo`, `testContext`)
- `hono-espalier/testing/postgres` — PGlite and PostgreSQL server test database helpers
- `hono-espalier/eslint` — ESLint flat config preset (`defineEslintConfig`)
- `hono-espalier/tsconfig.json` — strict TypeScript base config
- `hono-espalier/espalier` — locked pure-HTTP Espalier rule tree
- `hono-espalier/espalier/base` — unlocked composable HTTP core for custom persistence layers
- `hono-espalier/espalier/postgres-base` — unlocked PostgreSQL + Kysely base
- `hono-espalier/espalier/postgres` — locked PostgreSQL + Kysely rule tree (external schema)
- `hono-espalier/espalier/postgres-migrations` — locked PostgreSQL + Kysely + frozen goose migrations rule tree

## CLI (`hono-espalier`)

- `hono-espalier init <dir>` — scaffold a new governed API
- `hono-espalier routes [--check]` — generate or check `src/routes.gen.ts`
- `hono-espalier openapi [--check]` — generate or check `openapi.json`
- `hono-espalier openapi-breaks <commit>` — report breaking OpenAPI changes since `<commit>`
- `hono-espalier db-types [--check]` — generate or check `src/database/types.gen.ts`
- `hono-espalier db-reset` — recreate the local development database from `database.config.ts`
- `hono-espalier build-wire` — build client wire schemas into `dist/wire/`
- `hono-espalier lint [--base <commit> | --unlock]` — run `espalier lint` plus config and framework-version lock checks
- `hono-espalier untested` — list `src/` modules without unit tests
