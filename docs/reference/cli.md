# Command line

Run commands in the project's folder, with `pnpm exec hono-espalier <command>` or `npx hono-espalier <command>`. Most have a script in `package.json`, listed [below](#scripts-of-a-project).

## `init <directory>`

Makes a new project. Refuses a directory that has a `package.json`.

| Option | |
| --- | --- |
| `--postgres` | PostgreSQL and Kysely, with a schema that something else owns |
| `--with-migrations` | The same, with goose migrations in the project |
| `--npm`, `--pnpm` | The package manager; pnpm by default |
| `--workspace` | For a package in a monorepo: leaves out the hook, the workflow and other files that belong to the repository |
| `--name <name>` | The package name; the directory's name by default. May have a scope |

## `adopt`

Adds what an existing project lacks of the setup. See [Adopting](../adopting.md).

| Option | |
| --- | --- |
| `--dry-run` | Writes nothing, and shows how existing files differ |
| `--http`, `--postgres`, `--with-migrations` | The rule tree, instead of working it out |
| `--npm`, `--pnpm`, `--workspace`, `--name <name>` | As for `init` |

## `endpoint '<METHOD> <path>' ['what it is for']`

Adds an endpoint: its declaration, files and test. Then runs `routes`, `openapi` and `guidance`.

```sh
hono-espalier endpoint 'GET /api/v1/films/{film}' 'a film, by its name'
```

`--with <file>` adds an optional file, such as `types.ts`, and may be repeated. If a file cannot be made, nothing is left behind.

## `routes [--check]`

Writes `src/routes.gen.ts` from the folders of `src/routes/`. With `--check`, here and below, it writes nothing and fails when the file is out of date.

## `openapi [--check]`

Writes `openapi.json` from the endpoints. Needs no database or service.

## `openapi-breaks <commit>`

Lists what `openapi.json` breaks for callers since a commit or tag, private endpoints included. Exits with 1 if there is anything.

## `db-types [--check]`

Writes `src/database/types.gen.ts` from the migrations. `database.config.ts` must set `tables`.

## `db-reset`

Deletes the local database and makes it again from the migrations. Reads `DATABASE_URL`, and refuses a host other than `localhost`, `127.0.0.1` or `[::1]`. Use the `db:reset` script, which reads `envs/serve.env`.

## `build-wire`

Writes the schemas for clients to `dist/wire/`. See [Client schemas](../client-schemas.md).

## `lint [--base <commit> | --unlock]`

Runs `espalier lint` against the last commit, and checks that nothing changed that needs approval. Needs a Git repository with a commit.

| Option | |
| --- | --- |
| `--base <commit>` | Compares with another commit, branch or tag. Ignores an unlock |
| `--unlock` | Lets the next commit change what needs approval. For a person to run |

## `untested`

Lists files of `src/` that could have a unit test and do not, with the command that makes each.

## Scripts of a project

| Script | |
| --- | --- |
| `serve` | Runs the API from its source |
| `check` | Every check that needs no service |
| `verify` | `check`, and the integration tests where there is a database |
| `test`, `test:integration` | The unit tests, the integration tests |
| `lint`, `lint:code` | The rules, ESLint |
| `typecheck` | TypeScript |
| `fmt` | Prettier |
| `routes`, `openapi`, `db:types`, `guidance` | Write the generated files |
| `openapi:breaks`, `untested` | The commands of those names |
| `db:up`, `db:down`, `db:reset` | Start, stop and remake the local database |
| `build`, `build:wire`, `image` | Write `dist/`, `dist/wire/` and the Docker image |
| `hooks` | Installs the commit hook in this clone |
| `architecture:unlock` | `lint --unlock` |

`routes`, `openapi`, `db:types`, `guidance` and `fmt` each have a `:check` form that writes nothing. Scripts that start with `db:` are in projects with a database, and `db:types` only in those with migrations. `hooks` is left out in a workspace.

## Environment variables

| Variable | Used by | |
| --- | --- | --- |
| `ENVIRONMENT` | programs | The file of `configs/`; `local` by default |
| `DATABASE_URL` | programs, `db:reset` | The database |
| `DATABASE_PORT` | `compose.yaml`, tests, `db:types` | The local port of PostgreSQL; 5462 by default |
| `ADMIN_DATABASE_URL` | tests, `db:types` | A connection that may create databases, instead of the one in `compose.yaml` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | programs | The collector for traces |
