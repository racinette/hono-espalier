# hono-espalier

A pnpm monorepo containing [`hono-espalier`](packages/hono-espalier/README.md) — a statically governed HTTP API framework built on Hono, Zod, and Espalier with optional PostgreSQL/Kysely layering — and [`examples/cinema`](examples/cinema/README.md), a complete reference API built on top of it.

## Workspace layout

- `packages/hono-espalier` — `hono-espalier` npm package: HTTP/schema/wire/client/program/settings runtime, optional PostgreSQL/Kysely runtime and PGlite testing helpers, ESLint/TypeScript presets, `hono-espalier` CLI, and layered Espalier v0.18.0 virtual rule trees (`hono-espalier/espalier`, `/espalier/base`, `/espalier/postgres-base`, `/espalier/postgres`, `/espalier/postgres-migrations`).
- `examples/cinema` — Cinema reference API consuming `hono-espalier` via `workspace:*` and extending `hono-espalier/espalier/postgres-migrations`.

## Quick start

```sh
pnpm install
pnpm run build
pnpm run check          # everything needing no Docker services
pnpm run verify         # full verification including cinema Docker integration tests
```

## Publishing

`hono-espalier` targets public npm (`https://registry.npmjs.org`). Push a `v*` tag or dispatch `.github/workflows/publish.yml` to publish.
