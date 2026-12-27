# Cinema

An example API built on `hono-espalier`: films, their screenings, posters, ratings and bookings. It uses PostgreSQL with its own migrations, Redis, a store of files and another HTTP service.

## Run it

From the root of the repository, `pnpm install && pnpm run build`. Then here:

```sh
cp envs/serve.env.example envs/serve.env
cp envs/key.env.example envs/key.env
pnpm run db:up               # PostgreSQL and Redis
pnpm run db:reset            # gives the database its schema, and deletes what it had
pnpm run key --caller ann    # prints a key, which writing needs
pnpm run serve
```

The API is at <http://127.0.0.1:8797>, and its documentation at `/api/docs`. Add a film:

```sh
curl -X POST http://127.0.0.1:8797/api/films \
  -H "Authorization: Bearer <key>" -H 'Content-Type: application/json' \
  -d '{"film":"metropolis","title":"Metropolis","year":1927,"minutes":153,"actors":["Brigitte Helm"]}'
```

The service that has the reviews is not part of the example, so `/rating` answers 502 unless something listens at `REVIEWS_URL`.

## Where to look

| To see                                       | Read                                                                |
| -------------------------------------------- | ------------------------------------------------------------------- |
| A list in pages, with a cursor               | `src/routes/api/films/GET/`                                         |
| A write that finds a name taken              | `src/routes/api/films/POST/`                                        |
| An upload and a download                     | `src/routes/api/films/[film]/poster/`                               |
| A service that may be away, and a cache      | `src/routes/api/films/[film]/rating/GET/`                           |
| A request done once however often it is sent | `src/routes/api/films/[film]/screenings/[screening]/bookings/POST/` |
| Server-sent events                           | `src/routes/api/films/[film]/screenings/[screening]/seats/GET/`     |
| Keys, rate limits, locks, transactions       | `src/middlewares/`, `src/methods.ts`                                |
| Tests with a service cut off                 | `test/integration/outage.test.ts`                                   |

What belongs where is in `AGENTS.md`. The guides are in [`docs/`](../../docs/README.md).

## Check it

```sh
pnpm run check     # needs no service
pnpm run verify    # with the integration tests
```

PostgreSQL listens on port 5462 and Redis on 6392. If something else has them, move them: `DATABASE_PORT=5472 CACHE_PORT=6402 pnpm run verify`. Put the same ports in `envs/serve.env` and `envs/key.env`.
