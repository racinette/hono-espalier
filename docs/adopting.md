# Adopting it in an existing project

`adopt` adds the setup of a new project to one that is already there. It never changes a file that exists, except to add what is missing to `package.json`.

```sh
pnpm add --save-exact hono-espalier       # npm install --save-exact hono-espalier
pnpm exec hono-espalier adopt --dry-run   # shows what it would do, and changes nothing
pnpm exec hono-espalier adopt
```

It adds the configuration of Espalier, ESLint and TypeScript, the modules that ask for approval, the commit hook, the CI workflow, Dependabot's settings, and the scripts and packages. For files you already have, it lists those that lack something, and `--dry-run` shows the difference. Merge those by hand.

It works out what kind of project it is. Say so yourself if it is wrong:

| It looks at | To decide | Or pass |
| --- | --- | --- |
| The lockfile | npm or pnpm | `--npm`, `--pnpm` |
| A `package.json` further up in the repository | whether it is in a workspace | `--workspace` |
| `pg`, `kysely` and goose migrations | the rule tree | `--http`, `--postgres`, `--with-migrations` |

## Move the source

`adopt` does not touch `src/`. Until the source fits the rules, `lint` lists what does not. A good order:

1. **Make a new project beside yours** with `init` and the same options. Copy from it what every project needs: `src/app.ts`, `src/methods.ts`, `src/types.ts`, `src/config.ts`, `src/bin/`, `src/envs/`, `src/shared/schemas/` and `test/support/`.
2. **Move the settings** into `configs/` and `src/envs/`. See [Services and settings](services-and-settings.md).
3. **Move calls to other services** into `src/clients/`.
4. **Move the endpoints**, one at a time. Make each with `hono-espalier endpoint`, then fill in its schema, handler and test. See [Endpoints](endpoints.md).
5. **Run `lint` after each step**, and `check` once it is clean.

All endpoints must be under `/api/`. If yours are not, a proxy in front can rewrite the old paths while callers move.

## Upgrading later

Install the new version of `hono-espalier`, exactly, and the version of `espalier` it depends on. Then:

```sh
pnpm exec hono-espalier adopt    # adds what new projects have gained
pnpm run guidance                # the rules may have new guidance
pnpm run check
```

The version needs approval, so a person runs `architecture:unlock` before that commit. See [Releases and approval](releases.md#allow-a-change).
