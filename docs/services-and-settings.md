# Services and settings

## Settings or environment?

| | Settings | Environment |
| --- | --- | --- |
| **For** | Ports, timeouts, limits, sizes | Addresses and secrets |
| **Values in** | `configs/<environment>.json`, committed | Environment variables; `envs/<program>.env` locally, ignored by Git |
| **Schema in** | `src/config.ts` | `src/envs/<program>.ts` |
| **Read by** | `configOf(configSchema, env.ENVIRONMENT)` | `envOf(serveEnvSchema, process.env)` |

`ENVIRONMENT` names the settings file, and is `local` when it is not set. A program that finds something wrong with either stops at once and says what. Only programs in `src/bin/` read `process.env`; everything else is given what it needs.

**To add a setting**, add it to `src/config.ts` with a `.describe(...)`, and to every file in `configs/`. Unknown and missing settings are both errors.

**To add a variable**, add it to `src/envs/serve.ts` and to `envs/serve.env.example`. `lint` compares the two.

**To add an environment**, such as `staging`, declare it in `espalier/configs/staging.json.mjs` with `export const description = 'where releases are tried';`, write `configs/staging.json`, and run `guidance`.

### The settings of a new project

| Setting | |
| --- | --- |
| `logLevel` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` |
| `http.host`, `http.port` | Where the API listens. Port 0 is any free one |
| `http.mostBodyBytes` | The longest JSON body |
| `http.proxies` | How many proxies are in front, for finding a caller's address. **Set this correctly**: too high, and callers can make up their address |
| `http.origins` | Origins whose pages may call the API, or `"*"`. Do not use `"*"` if you identify callers by cookie |
| `metrics.host`, `metrics.port` | Where metrics are served |
| `database.pool`, `database.silenceMs` | See [Database](database.md#connections) |

## Clients of other services

Everything the API asks over the network, other than its database, is a client: an HTTP API, a cache, an object store. Each is a folder in `src/clients/`.

`schema.ts` describes what you read of its answers. Use `z.object`, so new fields do not break you:

```ts
export const ratingSchema = z
  .object({
    stars: z.number().min(0).max(5),
    reviews: z.number().int().positive(),
  })
  .readonly() satisfies JsonSchema;
```

`types.ts` has the client as handlers see it:

```ts
export type Rating = z.infer<typeof ratingSchema>;

export type Reviews = {
  readonly ratingOf: ClientMethod<[title: string], Rating | null>;
  readonly close: () => Promise<void>;
};
```

`client.ts` makes it. Each call is a `method`, from `hono-espalier/clients`:

```ts
export const reviews = ({
  url,
  timeoutMs,
}: {
  readonly url: string;
  readonly timeoutMs: number;
}): Reviews => ({
  ratingOf: method({
    output: ratingSchema.nullable(),
    run: async (title: string) => {
      const asked = new URL('/rating', url);
      asked.searchParams.set('title', title);
      const response = await fetch(asked, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 404) return null;
      if (!response.ok)
        throw new Error(`The reviews answered ${String(response.status)}.`);
      return response.json();
    },
  }),
  close: () => Promise.resolve(),
});
```

A `method` never throws. It returns `{ output }`, checked by the schema, or `{ error }`, so a handler has to deal with failure before it can reach the value:

```ts
const found = await reviews.ratingOf(title);
if ('error' in found) {
  log.warn({ err: found.error }, 'The reviews did not say.');
  return reply(502, { error: 'noReviews', message: '...' });
}
return reply(200, { rating: found.output });
```

Always set a time limit. Nothing is retried for you. For a method that returns bytes, pass `streams: true` and return an object with a `stream`.

### Connect it

1. Add its address to `src/envs/serve.ts` and `envs/serve.env.example`, and its settings to `src/config.ts` and `configs/*.json`.
2. Add it to `Clients` in `src/types.ts`: `export type Clients = { readonly reviews: Reviews };`
3. Make it in `src/bin/shared/dependencies.ts`:

   ```ts
   const clients: Clients = {
     reviews: reviews({ url: env.REVIEWS_URL, ...config.reviews }),
   };
   ```

4. Test it in `test/integration/clients/`, against the service or a stand-in.

Handlers now have `reviews` in their context, without its `close`, which is called when the program stops.

## Programs

Each file directly in `src/bin/` is a program, and `serve.ts` is the API. For another, such as a scheduled job or an admin command, add `src/bin/<name>.ts`, its environment in `src/envs/<name>.ts` and `envs/<name>.env.example`, and a script in `package.json`:

```json
"key": "tsx --env-file-if-exists=envs/key.env src/bin/key.ts"
```

Keep it thin: read the environment and settings, connect, and call one function. The example's [`key.ts`](../examples/cinema/src/bin/key.ts) makes API keys.
