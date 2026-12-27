# Getting started

This tutorial makes an API that writes notes to PostgreSQL and reads them back. You need:

- Node 24.11.1 or later
- pnpm (or npm: pass `--npm` to `init`)
- Git
- Docker, for the database

## 1. Make the project

```sh
npx hono-espalier init my-api --with-migrations
cd my-api
git init
pnpm install
pnpm run openapi     # writes openapi.json
pnpm run guidance    # writes the AGENTS.md files
git add -A && git commit -m "Initial commit"
pnpm run hooks       # runs `check` before each commit
pnpm run check
```

The order matters. `guidance` describes the repository, so `git init` comes first, and `lint` compares the project with its last commit, so commit before `check`.

> **`ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`?** pnpm refuses versions published within the last day. Wait, or list the package under `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`.

`--with-migrations` gives a project that owns its database schema. There are two other kinds:

| Command | What you get |
| --- | --- |
| `init my-api` | No database |
| `init my-api --postgres` | PostgreSQL, with a schema that something else owns |
| `init my-api --with-migrations` | PostgreSQL, with migrations in the project |

## 2. Start it

```sh
cp envs/serve.env.example envs/serve.env
pnpm run db:up       # starts PostgreSQL
pnpm run serve
```

The API listens on <http://127.0.0.1:8797>. Try `/api/status`, which asks the database for the time, and `/api/docs`, which is Swagger UI. Stop the server with Ctrl+C.

> **Port 5462 is taken?** Set another with `DATABASE_PORT=5472 pnpm run db:up`, and put the same port in `DATABASE_URL` in `envs/serve.env`. Keep the variable set when you run `verify`.

## 3. Add a table

Write `migrations/00001_notes.sql`:

```sql
-- +goose Up
CREATE TABLE notes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  text text NOT NULL,
  written_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE notes;
```

Then:

```sh
pnpm run db:types    # writes src/database/types.gen.ts
pnpm run db:reset    # makes the local database again, with the new schema
```

`db:reset` deletes everything in the local database.

## 4. Add two endpoints

```sh
pnpm exec hono-espalier endpoint 'POST /api/v1/notes' 'writes a note down'
pnpm exec hono-espalier endpoint 'GET /api/v1/notes/{note}' 'a note, by its number'
```

Each command makes a folder named for the URL and the method, such as `src/routes/api/v1/notes/POST/`, and a test. The files have `TODO`s in them. The next steps replace their contents.

### What both endpoints share

A `bigint` has no form in JSON, so the API sends it as text. Add that form to the end of `src/shared/schemas/stored.wire.ts`:

```ts
/** A number the database gave a row, in digits. */
export const idSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,17}$/) satisfies JsonSchema;
```

And add the conversion to the end of `src/shared/schemas/stored.ts`:

```ts
/** A number the database gave a row: a bigint on the server, and text in JSON. */
export const idSchema = z.codec(wire.idSchema, z.bigint(), {
  decode: (text) => BigInt(text),
  encode: (id) => String(id),
}) satisfies JsonSchema;
```

Now describe a note, in a new file, `src/shared/schemas/notes.ts`:

```ts
/** What the API says of a note. */
import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';
import { idSchema, momentSchema } from './stored.js';

export const noteTextSchema = z
  .string()
  .min(1)
  .max(2000)
  .describe('What the note says.') satisfies JsonSchema;

export const noteSchema = z
  .object({
    id: idSchema.describe('The number of the note.'),
    text: noteTextSchema,
    written_at: momentSchema.describe('When it was written.'),
  })
  .readonly()
  .describe('A note.') satisfies JsonSchema;
```

### `POST /api/v1/notes`

In `src/routes/api/v1/notes/POST/`, `schema.ts`:

```ts
import type { JsonSchema } from 'hono-espalier/schema';
import { z } from 'zod';
import { noteTextSchema } from '#src/shared/schemas/notes.js';

export const bodySchema = z
  .strictObject({ text: noteTextSchema })
  .describe('The note to write.') satisfies JsonSchema;

export { noteSchema as answerSchema } from '#src/shared/schemas/notes.js';
```

`queries.ts`:

```ts
import type { Db } from '#src/database/types.js';

/** Writes a note, and gives back its row. */
export const addNote = (db: Db, text: string) =>
  // eslint-disable-next-line no-restricted-syntax -- An insert of one row gives one row back.
  db
    .insertInto('notes')
    .values({ text })
    .returning(['id', 'text', 'written_at'])
    .executeTakeFirstOrThrow();
```

`route.ts`:

```ts
import { reply } from 'hono-espalier/http';
import { POST } from '#src/methods.js';
import { addNote } from './queries.js';
import { answerSchema, bodySchema } from './schema.js';

export const route = POST({
  summary: 'Write a note',
  description: 'Keeps the text, and answers with the note as it is kept.',
  body: bodySchema,
  answers: { 201: answerSchema },
  handle: async ({ db }, { body }) => reply(201, await addNote(db, body.text)),
});
```

### `GET /api/v1/notes/{note}`

In `src/routes/api/v1/notes/[note]/GET/`, `schema.ts`:

```ts
import type { JsonSchema, UrlSchema } from 'hono-espalier/schema';
import { z } from 'zod';
import { errorNamed } from '#src/shared/schemas/errors.js';
import { idSchema } from '#src/shared/schemas/stored.js';

export const paramsSchema = z
  .object({ note: idSchema.describe('The number of the note.') })
  .describe('Which note it is.') satisfies UrlSchema;

export { noteSchema as answerSchema } from '#src/shared/schemas/notes.js';

export const noSuchNoteSchema = errorNamed(
  'noSuchNote',
  'No note has this number.',
) satisfies JsonSchema;
```

`queries.ts`:

```ts
import type { Db } from '#src/database/types.js';

/** A note by its number, or undefined where there is none. */
export const noteOf = (db: Db, note: bigint) =>
  db
    .selectFrom('notes')
    .select(['id', 'text', 'written_at'])
    .where('id', '=', note)
    .executeTakeFirst();
```

`route.ts`:

```ts
import { reply } from 'hono-espalier/http';
import { GET } from '#src/methods.js';
import { noteOf } from './queries.js';
import { answerSchema, noSuchNoteSchema, paramsSchema } from './schema.js';

export const route = GET({
  summary: 'A note',
  description: 'The note of this number.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchNoteSchema },
  handle: async ({ db }, { params }) => {
    const note = await noteOf(db, params.note);
    return note === undefined
      ? reply(404, { error: 'noSuchNote', message: 'No note has this number.' })
      : reply(200, note);
  },
});
```

The handler never parses or formats anything. `params.note` is already a `bigint`, and the row goes out as it was read, because `answerSchema` writes the `bigint` and the `Date` as JSON. An answer whose status or body is not declared in `answers` does not compile.

## 5. Test them

Unit tests call the handler directly. The database is PostgreSQL inside the test process, so Docker is not needed.

`test/unit/routes/api/v1/notes/POST/route.test.ts`:

```ts
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { route } from '../../../../../../../src/routes/api/v1/notes/POST/route.js';
import { asked, context } from '../../../../../../support/context.js';
import type { Given } from '../../../../../../support/context.js';

describe('POST /api/v1/notes', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context();
  });

  test('201: the note, as it is kept', async () => {
    const answer = await route.handle(
      given.context,
      asked({ body: { text: 'Buy milk' } }),
    );
    assert.equal(answer.status, 201);
    assert.equal(answer.body.text, 'Buy milk');
    const kept = await given.db.selectFrom('notes').select('text').execute();
    assert.deepEqual(kept, [{ text: 'Buy milk' }]);
  });
});
```

`test/unit/routes/api/v1/notes/[note]/GET/route.test.ts`:

```ts
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { route } from '../../../../../../../../src/routes/api/v1/notes/[note]/GET/route.js';
import { asked, context } from '../../../../../../../support/context.js';
import type { Given } from '../../../../../../../support/context.js';

describe('GET /api/v1/notes/{note}', () => {
  let given: Given;
  beforeEach(async () => {
    given = await context();
    await given.db.insertInto('notes').values({ text: 'Buy milk' }).execute();
  });

  test('200: the note', async () => {
    const answer = await route.handle(
      given.context,
      asked({ params: { note: 1n } }),
    );
    assert.equal(answer.status, 200);
    assert.equal(answer.body.text, 'Buy milk');
  });

  test('404: where no note has the number', async () => {
    const answer = await route.handle(
      given.context,
      asked({ params: { note: 2n } }),
    );
    assert.equal(answer.status, 404);
    assert.equal(answer.body.error, 'noSuchNote');
  });
});
```

Every status in `answers` needs a test whose name starts with it. `lint` reports one that is missing.

## 6. Check and run

```sh
pnpm run openapi     # the schemas changed, so the description did
pnpm run fmt
pnpm run check
pnpm run serve
```

In another terminal:

```console
$ curl -X POST http://127.0.0.1:8797/api/v1/notes \
    -H 'Content-Type: application/json' -d '{"text":"Buy milk"}'
{"id":"1","text":"Buy milk","written_at":"2026-12-27T14:58:21.258Z"}

$ curl http://127.0.0.1:8797/api/v1/notes/9
{"error":"noSuchNote","message":"No note has this number."}
```

Both endpoints are now at `/api/docs` too. Commit, and the hook runs `check` again.

## Next

- [Concepts](concepts.md): why the files are where they are
- [Endpoints](endpoints.md): queries, uploads, events and errors
- [Middlewares](middlewares.md): who may write a note
- [Releases](releases.md): what changes once `/api/v1/` has callers
