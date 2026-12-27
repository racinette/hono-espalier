# Database

PostgreSQL is optional. This page is for projects made with `--postgres` or `--with-migrations`. Queries are written with [Kysely](https://kysely.dev).

## Where the schema comes from

`database.config.ts` says which migrations make the schema. The tests, `db:types` and `db:reset` all read it.

```ts
import { ways } from 'hono-espalier/postgres';
import type { Source } from 'hono-espalier/postgres';

export default {
  migrations: ['migrations/*.sql'],
  up: ways.goose,
  tables: ['public.*'],
} satisfies Source;
```

| Field | |
| --- | --- |
| `migrations` | Globs from the project's folder, run in order of file name. One that starts with `!` excludes |
| `up` | Picks the "up" part of a file: `ways.goose`, `ways.dbmate`, `ways.nodePgMigrate`, or your own `(text, file) => string`. Leave it out when a file has nothing else |
| `tables` | The tables `db:types` writes types for. Leave it out when another package exports the types |
| `statement` | Called with each statement, to skip or replace one that a test database cannot run |
| `engine` | `'pglite'` (the default) or `'postgres'`; see [below](#when-pglite-is-not-enough) |

**Nothing here migrates a real database.** Deploying the migrations is up to you, with goose or whichever tool wrote them. The migrations are plain files in its format.

### A schema that something else owns

With `--postgres`, point `migrations` at the files of the other project, for example `['../db/migrations/*.sql']`, so the tests have the schema. Then import the table types from the package that owns them, in `src/database/types.ts`:

```ts
export type { DB } from '@acme/db';
```

Packages in the same npm scope as the project may be imported by endpoints, queries and `src/database/`.

## Migrations

With `--with-migrations`, files are named `00001_notes.sql`, `00002_tags.sql` and so on, with no gaps. Each has a way up and a way down:

```sql
-- +goose Up
ALTER TABLE notes ADD COLUMN pinned boolean NOT NULL DEFAULT false;

-- +goose Down
ALTER TABLE notes DROP COLUMN pinned;
```

After adding one, run `db:types`, and `db:reset` for your local database. A migration that was [released](releases.md) can no longer change; write another.

`db:reset` builds the new database first and swaps it in only if the whole schema runs. It deletes all local data, and refuses any host other than this machine.

## Queries

Queries are functions in the endpoint's `queries.ts`. They take a `Db`, know nothing of HTTP, and return rows or `undefined`:

```ts
export const noteOf = (db: Db, note: bigint) =>
  db
    .selectFrom('notes')
    .select(['id', 'text', 'written_at'])
    .where('id', '=', note)
    .executeTakeFirst();
```

`Db` is either the pool or a transaction, so a query works in both.

- **Let the write tell you.** Do not read first to see whether a name is free: another request may take it in between. Use `.onConflict((on) => on.doNothing()).returning(...)`, and no row means that it was taken.
- **`...OrThrow` needs a reason.** ESLint refuses it unless a comment says why a missing row would be a mistake.
- **`sql` is only for `src/shared/sql/`.** Use `eb.fn(...)` for functions. What the builder cannot say becomes a small typed function there.
- **A `bigint` column is a `bigint`**, not text.

### Domains

A database domain gets a type of the same name, in PascalCase, in `src/database/types.ts`, and `db:types` uses it for the columns of that domain. A function in `src/database/domains.ts` makes and checks its values. The example has [`slug`](../examples/cinema/src/database/domains.ts).

## Transactions

Open one around the statements that belong together:

```ts
const order = await db.transaction().execute(async (tx) => {
  const made = await addOrder(tx, body);
  await addLines(tx, made.id, body.lines);
  return made;
});
```

Inside it use only `tx`. Asking `db` there uses another connection, which can wait for the transaction forever; the test database throws when you do it. Do not call other services inside either, as they hold the transaction open and cannot be undone.

For reads that must agree with each other:

```ts
db.transaction()
  .setIsolationLevel('repeatable read')
  .setAccessMode('read only')
  .execute(async (tx) => ...)
```

To have one for the whole request, use a [middleware](middlewares.md#hold-a-transaction).

## Connections

`src/bin/shared/dependencies.ts` makes the pool with `connect`. Two settings in `configs/*.json` control it: `database.pool` is the most connections, and `database.silenceMs` is how long a query may wait without a word from the server before its connection is dropped. A lost connection fails the query that was on it, and the next one opens another.

## When PGlite is not enough

Unit tests and `db:types` run on [PGlite](https://pglite.dev), PostgreSQL inside the process. If your schema needs something it lacks, such as an extension:

1. Try `statement` in `database.config.ts`, to skip what nothing depends on, such as a grant to a role that does not exist.
2. Otherwise set `engine: 'postgres'`. The unit tests then use the server in `compose.yaml`, so `check` needs `db:up` first.

The versions of PGlite and `pgsql-parser` must match the PostgreSQL image in `compose.yaml`. `lint` checks that, so upgrade them together.
