/** `src/tooling/wire.ts`: what a client imports of the API, with `.wire.ts` and `hono-espalier/schema` -> `hono-espalier/wire`. */
import assert from 'node:assert/strict';
import {
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import type { z } from 'zod';
import { wire } from '../../src/tooling/wire.js';

const pkgRoot = path.resolve(import.meta.dirname, '../..');
const cinemaRoot = path.resolve(pkgRoot, '../../examples/cinema');

/** A project of these files, with the packages of examples/cinema (including hono-espalier). */
function projectOf(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'wire-'));
  symlinkSync(
    path.join(cinemaRoot, 'node_modules'),
    path.join(root, 'node_modules'),
  );
  writeFileSync(path.join(root, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(
    path.join(root, 'tsconfig.json'),
    readFileSync(path.join(cinemaRoot, 'tsconfig.json')),
  );
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

test("cinema's schemas are each written, rewrite /schema -> /wire, and lead nowhere else", () => {
  const out = `dist/wire-test-${String(process.pid)}`;
  try {
    const written = wire(cinemaRoot, out);
    const endpoints = globSync('src/routes/**/schema.ts', {
      cwd: cinemaRoot,
    }).map((file) => path.relative('src', file).replace(/\.ts$/, ''));
    for (const endpoint of endpoints)
      for (const kind of ['.js', '.d.ts'])
        assert.ok(written.includes(`${endpoint}${kind}`), endpoint + kind);
    assert.ok(!written.some((file) => file.includes('.wire.')));
    for (const file of written) {
      const text = readFileSync(path.join(cinemaRoot, out, file), 'utf8');
      assert.doesNotMatch(
        text,
        /#src\/|from 'node:|database\/|hono-espalier\/schema/,
        file,
      );
    }
  } finally {
    rmSync(path.join(cinemaRoot, out), { recursive: true, force: true });
  }
});

test('a client reads a codec and a cursor as the JSON they are written as', async () => {
  // A cursor as a project writes one: opaque text to a client, its position to the server.
  const root = projectOf({
    'src/shared/schemas/cursor.wire.ts':
      "import { z } from 'zod';\nexport const cursorOf = (_position: z.ZodObject) => z.string();\n",
    'src/shared/schemas/cursor.ts':
      "import { z } from 'zod';\nimport * as wire from './cursor.wire.js';\nexport const cursorOf = <P extends z.ZodObject>(position: P) => z.codec(wire.cursorOf(position), position, { decode: (text) => JSON.parse(atob(text)) as z.input<P>, encode: (at) => btoa(JSON.stringify(at)) });\n",
    'src/shared/schemas/stored.wire.ts':
      "import { z } from 'zod';\nexport const momentSchema = z.iso.datetime();\n",
    'src/shared/schemas/stored.ts':
      "import { z } from 'zod';\nimport * as wire from './stored.wire.js';\nexport const momentSchema = z.codec(wire.momentSchema, z.date(), { decode: (text) => new Date(text), encode: (at) => at.toISOString() });\n",
    'src/routes/api/a/GET/schema.ts':
      "import { z } from 'zod';\nimport { cursorOf } from '#src/shared/schemas/cursor.js';\nimport { momentSchema } from '#src/shared/schemas/stored.js';\nconst placeSchema = z.object({ at: momentSchema });\nexport const answerSchema = z.object({ at: momentSchema, next: cursorOf(placeSchema).nullable() });\n",
  });
  try {
    wire(root);
    const { answerSchema } = (await import(
      pathToFileURL(path.join(root, 'dist/wire/routes/api/a/GET/schema.js'))
        .href
    )) as { answerSchema: z.ZodType };
    const page = { at: '2026-01-01T20:00:00.000Z', next: 'eyJhdCI6MX0' };
    assert.deepEqual(answerSchema.parse(page), page);
    assert.match(
      readFileSync(
        path.join(root, 'dist/wire/routes/api/a/GET/schema.d.ts'),
        'utf8',
      ),
      /at: z\.ZodISODateTime;\s*next: z\.ZodNullable<z\.ZodString>/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a schema that reaches server-only code is refused, and nothing is written', () => {
  const root = projectOf({
    'src/shared/schemas/stored.ts':
      "import { gzipSync } from 'node:zlib';\nimport { z } from 'zod';\nexport const bytesSchema = z.string().transform((text) => gzipSync(text));\n",
    'src/routes/api/a/GET/schema.ts':
      "import { bytesSchema } from '#src/shared/schemas/stored.js';\nexport const answerSchema = bytesSchema;\n",
  });
  try {
    assert.throws(
      () => wire(root),
      /src\/routes\/api\/a\/GET\/schema\.ts → src\/shared\/schemas\/stored\.ts: src\/shared\/schemas\/stored\.ts imports node:zlib, which a browser has not/,
    );
    assert.ok(!existsSync(path.join(root, 'dist/wire')));

    writeFileSync(
      path.join(root, 'src/shared/schemas/stored.wire.ts'),
      "import { z } from 'zod';\nexport const bytesSchema = z.base64();\n",
    );
    writeFileSync(
      path.join(root, 'src/shared/schemas/stored.ts'),
      "import { z } from 'zod';\nimport { sizeOf } from '#src/database/sizes.js';\nexport const bytesSchema = z.base64().refine((text) => sizeOf(text) > 0);\n",
    );
    assert.deepEqual(wire(root), [
      'routes/api/a/GET/schema.d.ts',
      'routes/api/a/GET/schema.js',
      'shared/schemas/stored.d.ts',
      'shared/schemas/stored.js',
    ]);

    rmSync(path.join(root, 'src/shared/schemas/stored.wire.ts'));
    assert.throws(() => wire(root), /src\/database\/sizes\.ts is the server's/);

    // Server-only package subpaths are refused too.
    writeFileSync(
      path.join(root, 'src/shared/schemas/stored.ts'),
      "import { reply } from 'hono-espalier/http';\nexport const bytesSchema = reply;\n",
    );
    assert.throws(
      () => wire(root),
      /imports hono-espalier\/http, which is server-only/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('what a browser has not does not compile, as Node is not there', () => {
  const root = projectOf({
    'src/routes/api/a/GET/schema.ts':
      "import { z } from 'zod';\nexport const answerSchema = z.string().refine((text) => Buffer.byteLength(text) < 10);\n",
  });
  try {
    assert.throws(
      () => wire(root),
      /does not compile[\s\S]*Cannot find name 'Buffer'/,
    );
    assert.ok(!existsSync(path.join(root, 'dist/wire')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
