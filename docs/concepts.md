# Concepts

## The idea

Most frameworks leave the structure of a project to convention. Here it is checked. A tree of rules says which files may exist, what each one contains and what it may import, and `lint` reports whatever does not fit. The same rules write the `AGENTS.md` files, so people and coding agents read exactly what is enforced.

In return you can rely on some things in every project:

- The folders of `src/routes/` are the URLs of the API.
- Each endpoint declares everything it reads and every status it answers with. TypeScript, the server, the tests and the OpenAPI description all use that one declaration.
- An endpoint never imports another endpoint.
- Handlers are given their database and clients, and never connect to anything themselves.

## The layout

```text
my-api/
├─ configs/             settings of each environment, none of them secret
├─ docker/              the image
├─ envs/                example environment variables of each program
├─ espalier/            this project's own rules and declarations
├─ migrations/          the database schema (--with-migrations)
├─ src/
│  ├─ bin/              the programs; serve.ts is the API
│  ├─ clients/          the other services the API asks
│  ├─ database/         the types of the database (PostgreSQL)
│  ├─ envs/             the schema of each program's environment variables
│  ├─ middlewares/      what a request goes through before its endpoint
│  ├─ routes/           the endpoints
│  ├─ shared/           what two or more endpoints use
│  ├─ app.ts            the server, and the errors it answers by itself
│  ├─ config.ts         the schema of configs/*.json
│  ├─ methods.ts        GET, POST, ... and the middlewares they are behind
│  └─ types.ts          the context a handler is given
├─ test/
│  ├─ integration/      tests on real services
│  ├─ support/          what the tests share
│  └─ unit/             one test for one file of src/, at the same path
├─ database.config.ts   where the schema comes from (PostgreSQL)
├─ espalier.config.yaml which rule tree the project is on
└─ openapi.json         the API's description, generated
```

### An endpoint is a folder

`GET /api/v1/films/{film}` is `src/routes/api/v1/films/[film]/GET/`:

| File | Holds | |
| --- | --- | --- |
| `schema.ts` | The Zod schemas of its parameters, query, body and answers | required |
| `route.ts` | Its declaration and its handler | required |
| `queries.ts` | What it asks the database | where it does |
| `types.ts` | Types of its schemas | where another file uses one |

It is also declared in `espalier/src/routes/.../ESPALIER.mjs`, with a line that says what it is for. `hono-espalier endpoint` writes all of these.

### Shared code has at least two users

A function, schema or query stays with the endpoint that uses it. When a second endpoint needs it, it moves to `src/shared/`. `lint` reports a shared file with fewer than two users. Files named `utils`, `helpers` or `common` are refused: name a file for what it holds.

## How a request is answered

1. The server gives the request an id, and finds the endpoint by its path and method.
2. The request goes through the endpoint's [middlewares](middlewares.md), in order. Any of them may answer instead.
3. The path parameters, the query and the body are read by their schemas. What does not read is answered with a 400.
4. The handler is called with the context and what was read. It returns `reply(status, body, headers)`.
5. The body is written by the schema of its status, the answer goes back out through the middlewares, and the request is logged.

Middlewares come before the schemas, so a caller who is not signed in gets a 401 and learns nothing about what was wrong with the request. A middleware can ask to have the parameters read first: see [decoded parameters](middlewares.md#read-parameters-in-a-middleware).

## Rule trees

`espalier.config.yaml` names the rule tree the project extends:

| `extends` | For |
| --- | --- |
| `hono-espalier/espalier` | An API with no database |
| `hono-espalier/espalier/postgres` | PostgreSQL with a schema that something else owns |
| `hono-espalier/espalier/postgres-migrations` | PostgreSQL with goose migrations in the project |

Two more are for building your own tree on: `hono-espalier/espalier/base`, which knows of no database, and `hono-espalier/espalier/postgres-base`. Use the first to support another kind of storage.

In its own `espalier/` folder a project declares its endpoints and environments, and may add guidance and checks to a rule it inherits. It cannot add new kinds of file there; those go in a tree of its own, which `espalier help config` describes.

Useful commands (with `pnpm exec`, or `npx` with npm):

```sh
espalier explain src/routes/api/v1/notes/POST/route.ts   # the rules of one file
espalier create test/unit/app.test.ts                    # a file from its template
espalier help                                            # the manual
```

## Generated files

These are committed, and never edited. `check` fails when one is out of date.

| File | Written by | Run it after |
| --- | --- | --- |
| `src/routes.gen.ts` | `routes` | moving or deleting an endpoint |
| `openapi.json` | `openapi` | changing a schema or a declaration |
| `src/database/types.gen.ts` | `db:types` | adding a migration |
| `AGENTS.md`, in many folders | `guidance` | changing anything in `espalier/`, or upgrading |

`hono-espalier endpoint` runs `routes`, `openapi` and `guidance` for you.

## `check` and `verify`

- `check` runs everything that needs no service: the generated files, the rules, formatting, types, ESLint and the unit tests. The commit hook runs it.
- `verify` starts the database, then runs `check` and the integration tests. CI runs it. In a project without a database it is the same as `check`.

Some changes also need a person's approval. See [Releases and approval](releases.md#what-needs-approval).
