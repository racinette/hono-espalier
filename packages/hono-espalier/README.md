# hono-espalier

Statically governed HTTP API framework built on Hono, Zod, and [Espalier](https://www.npmjs.com/package/espalier), with optional PostgreSQL/Kysely layering.

## Scaffolding a new API

```sh
npx hono-espalier init my-api                       # pure HTTP API (no database assumed)
npx hono-espalier init my-api --postgres            # PostgreSQL + Kysely (external schema)
npx hono-espalier init my-api --with-migrations     # PostgreSQL + Kysely + local goose migrations
```

Pass `--npm` or `--pnpm` (default: `--pnpm`), and `--workspace` when scaffolding inside an existing monorepo.

## Setting up a project that is there

```sh
npm install --save-exact hono-espalier   # or pnpm add --save-exact hono-espalier
npx hono-espalier adopt --dry-run        # what it would add, and how what is there differs
npx hono-espalier adopt
```

`adopt` adds what the project lacks of what `init` gives a new one: `espalier.config.yaml`, the modules that ask for approval, the presets of ESLint and TypeScript, the commit hook, the workflow, and the scripts and packages of `package.json`. What is there it never changes: it lists it. It tells npm or pnpm by the lockfile, a workspace by the repository, and the rule tree by `pg`, `kysely` and goose migrations; `--npm`, `--pnpm`, `--workspace`, `--http`, `--postgres` and `--with-migrations` say otherwise. Moving the source to where the rules want it is the project's own work, by what `lint` lists.

Run it again after an upgrade: it adds what has come since.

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
- `hono-espalier/espalier` — pure-HTTP Espalier rule tree
- `hono-espalier/espalier/base` — composable HTTP core for custom persistence layers
- `hono-espalier/espalier/postgres-base` — composable PostgreSQL + Kysely base
- `hono-espalier/espalier/postgres` — PostgreSQL + Kysely rule tree (external schema)
- `hono-espalier/espalier/postgres-migrations` — PostgreSQL + Kysely + goose migrations rule tree

## What needs approval

A project asks approval for its own rules and files: what a base asks for covers the base alone. `init` writes the modules that do:

- `espalier/ESPALIER.mjs` holds the rules (`needsApproval = { rules: true }`), and those of `src/routes/api/` and `migrations/` leave the notes on endpoints and migrations free.
- The modules of `eslint.config.js`, `tsconfig.json`, the commit hook and the workflow hold those files (`{ files: true }`).

## Releases

`lint.released` in `espalier.config.yaml` names what counts as a release, and every project needs it. `init` writes `v*`, or `<name>@*` with `--workspace`, whose tags are of all that is in it. Where every merge goes live, write `origin/main`. Until there is a release nothing is held, and `lint` says so. From then on:

- **Public endpoints** may grow and not break (`api-breaks`, `api-gone`). An endpoint is public where its path has a version, such as `/api/v1/films`; moving it out of its version takes it away. One without a version is private and may change freely.
- **Migrations** do not change (`migration-released`).

A person allows an exception for one commit with `architecture:unlock`, and it is not asked about again. `hono-espalier lint --base <last tag>` lists every break since that release. CI needs the full history and its tags (`fetch-depth: 0`).

## CLI (`hono-espalier`)

- `hono-espalier init <dir>` — scaffold a new governed API
- `hono-espalier adopt [--dry-run]` — add what the project here lacks of the set-up, and change nothing that is there
- `hono-espalier endpoint '<METHOD> <path>' ['what it is for'] [--with <file>]` — add an endpoint, declared, with its files, its test and what is generated
- `hono-espalier routes [--check]` — generate or check `src/routes.gen.ts`
- `hono-espalier openapi [--check]` — generate or check `openapi.json`
- `hono-espalier openapi-breaks <commit>` — list what `openapi.json` breaks since any `<commit>`, of private endpoints too
- `hono-espalier db-types [--check]` — generate or check `src/database/types.gen.ts`
- `hono-espalier db-reset` — recreate the local development database from `database.config.ts`
- `hono-espalier build-wire` — build client wire schemas into `dist/wire/`
- `hono-espalier lint [--base <commit> | --unlock]` — run `espalier lint` plus, where the project asks approval for its rules, checks that its config and framework version did not change
- `hono-espalier untested` — list `src/` modules without unit tests
