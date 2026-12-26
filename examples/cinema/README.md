# Cinema

The reference HTTP API built on `hono-espalier`, extending `hono-espalier/espalier/postgres-migrations`.

## Commands

```sh
pnpm run db:up
pnpm run check
pnpm run verify
```

The database listens on port 5462 and Redis on 6392. Where another project on the machine has them, the environment moves each service of `compose.yaml` by `[NAME]_PORT`, and the tests find it there: `DATABASE_PORT=5472 CACHE_PORT=6402 pnpm run verify`. `envs/serve.env` then has those ports in its URLs.
