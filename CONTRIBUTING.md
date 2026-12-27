# Contributing

This is about working on `hono-espalier` itself. To use it, read the [documentation](docs/README.md).

## Set up

You need the Node of `.nvmrc`, pnpm, and Docker for the integration tests.

```sh
pnpm install
pnpm run build       # the example and the CLI use dist/
pnpm run hooks       # runs `check` before each commit
pnpm run check       # everything that needs no service
pnpm run verify      # the same, and the example's integration tests
```

If port 5462 or 6392 is taken: `DATABASE_PORT=5472 CACHE_PORT=6402 pnpm run verify`.

## Where things are

```text
packages/hono-espalier/
├─ src/          the runtime, in TypeScript
│  ├─ entries/   what each import path exports
│  └─ tooling/   what the CLI uses of it
├─ cli/          the commands; setup.mjs is shared by init and adopt
├─ espalier/     the rule trees
├─ analysis/     what the rules parse and compare with
├─ presets/      ESLint and TypeScript
└─ test/
   ├─ unit/      the runtime
   ├─ scripts/   generated files and the schema
   ├─ rules/     the rules
   └─ cli/       init, adopt and lint, on real projects
examples/cinema/ an API that uses all of it
docs/            the documentation
```

The rule trees build on each other:

```text
base ─┬─ http                    (hono-espalier/espalier)
      └─ postgres-base ─┬─ postgres
                        └─ postgres-migrations
```

## Making a change

- **The runtime.** Rebuild with `pnpm run build` before you run the example or the CLI. Export new things from `src/entries/`.
- **A rule.** Test in `test/rules/` that it accepts a valid file and reports a bad one. Its `guidance` must say everything the check enforces. Then run `pnpm --filter cinema guidance` and commit the `AGENTS.md` files that changed.
- **The setup of a project.** Change `cli/setup.mjs`, and `adopt` offers it to existing projects too. The source of a new project is in `cli/init.mjs`.
- **What users see.** Update `docs/`, and `packages/hono-espalier/README.md`, which npm shows.

Test the package alone with `pnpm run test:package`, and the example alone with `pnpm run check:cinema`.

The example's rules need approval, like those of any project. A person allows a change to them for the next commit with `pnpm --filter cinema architecture:unlock`.

### Dependencies

Every version is exact. Dependabot proposes new ones each Monday. These are changed by hand, together:

- Node, in `.nvmrc`, `nodeVersion` in `cli/setup.mjs`, and the Dockerfile of the example
- PostgreSQL in `compose.yaml`, with `@electric-sql/pglite` and `pgsql-parser`

## Releasing

1. Raise `version` in `packages/hono-espalier/package.json`, and merge it.
2. Tag that commit with the version, and push the tag:

   ```sh
   git tag v0.1.3 && git push origin v0.1.3
   ```

3. `publish.yml` checks that the tag is the version, runs the package's tests, and stages it on npm. It uses npm's trusted publishing, so there is no token.
4. A maintainer approves it with a second factor, in Staged Packages on npmjs.com or with `npm stage approve <stage-id>`.
