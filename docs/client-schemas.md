# Client schemas

A browser app or another TypeScript program can use the API's own schemas, to check answers and to have their types.

```sh
pnpm run build:wire
```

This writes `dist/wire/`: JavaScript and type declarations for every endpoint's `schema.ts` and the shared schemas, without the database, Node or the rest of the server.

```text
dist/wire/
├─ routes/api/v1/notes/POST/schema.js
├─ routes/api/v1/notes/[note]/GET/schema.js
└─ shared/schemas/notes.js
```

```ts
import { answerSchema } from './wire/routes/api/v1/notes/[note]/GET/schema.js';

const response = await fetch('/api/v1/notes/1');
const note = answerSchema.parse(await response.json());
```

The files import `zod` and `hono-espalier/wire`, so the client needs both packages. How you give it the files, by publishing a package or through a workspace, is up to you.

## `.wire.ts` files

On the server a moment is a `Date`; in JSON it is text. A client wants the second. So a schema file with codecs has a `.wire.ts` beside it, which exports the same names as plain JSON:

```ts
// stored.wire.ts
export const momentSchema = z.iso.datetime() satisfies JsonSchema;
```

```ts
// stored.ts
import * as wire from './stored.wire.js';

export const momentSchema = z.codec(wire.momentSchema, z.date(), {
  decode: (text) => new Date(text),
  encode: (at) => at.toISOString(),
}) satisfies JsonSchema;
```

`build:wire` puts the first in place of the second, so for a client `note.written_at` is a string.

## When it fails

`build:wire` stops when a schema reaches something a client cannot have, and says how it got there. The causes are:

- a schema imports a Node module, or a file outside `src/routes/` and `src/shared/schemas/`
- a schema imports a part of `hono-espalier` other than `hono-espalier/schema`

Give the shared schema a `.wire.ts` that does without the import.
