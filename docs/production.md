# Running in production

## The image

```sh
pnpm run image     # docker build, tagged with the project's name
docker run -p 8797:8797 \
  -e ENVIRONMENT=production \
  -e DATABASE_URL=postgres://... \
  my-api
```

The image has the compiled `dist/`, the production packages and `configs/`. It runs as the user `node`, and holds no address or secret. **Always set `ENVIRONMENT`**: without it the program uses `configs/local.json`, which listens on 127.0.0.1 and cannot be reached from outside the container.

In a workspace it is built from the workspace's root, which has the lockfile. With pnpm the `Dockerfile` names no folder: pnpm finds the project by its name, and builds the packages of the workspace it depends on with it. With npm it names the project's folder, and another package of the workspace it depends on is added to it by hand.

`lint` checks that what the `Dockerfile` copies is in the folder `image` builds from, and that `Dockerfile.dockerignore` lets it in.

`docker/Dockerfile`'s Node version must match `.nvmrc`, and `lint` checks it.

A checklist before the first deployment:

- [ ] `http.proxies` is the number of proxies in front
- [ ] `http.origins` lists your origins, if browsers use the API
- [ ] `database.pool`, times the number of instances, fits what PostgreSQL allows
- [ ] the metrics port is reachable by Prometheus and not by the public
- [ ] something runs the migrations before the new version starts; the API does not

## Health checks

| Path | A 200 means | Use it for |
| --- | --- | --- |
| `/api/alive` | The program answers | Liveness: restart when it fails |
| `/api/status` | The database answers too | Readiness: stop sending traffic when it fails |

Do not restart on `/api/status`. The API keeps running while the database is away, answers 500 to what needs it, and recovers by itself. `/api/status` is only in projects with a database.

Successful checks are not logged or traced.

## Logs

JSON lines on stdout, one for each request:

```json
{"level":"info","time":1798383501282,"service":"my-api","request":"c173e5c9-c0db-4c02-aeda-0134e64b341b","method":"GET","route":"/api/v1/notes/{note}","path":"/api/v1/notes/1","status":200,"ms":6,"msg":"answered"}
```

`request` is the caller's `X-Request-Id`, or a new id, and the answer has it in the same header. Every line logged while a request is answered has it, along with `trace` when tracing is on. In a handler, use the `log` of the context.

## Metrics

Prometheus metrics are at `/metrics`, on the port of their own that `metrics.port` sets:

- `http_server_request_duration_seconds`, by `method`, `route` and `status`
- `db_pool_connections`, `db_pool_idle_connections` and `db_pool_waiting`, with a database
- Node's own: memory, CPU, event loop

Add one of yours in `src/bin/shared/dependencies.ts`, with `measured?.counted(name, help, read)`.

## Traces

Set `OTEL_EXPORTER_OTLP_ENDPOINT` to an OpenTelemetry collector that takes OTLP over HTTP, such as `http://collector:4318`. Requests, database queries and outgoing `fetch` calls are then traced, and an incoming `traceparent` is continued. Without the variable none of the tracing code is loaded.

## Stopping

On `SIGTERM` or `SIGINT` the program takes no new connections, ends event streams, finishes the requests it has, then closes the database and the clients. If that takes more than 5 seconds it exits anyway, so give it a little longer than that before you kill it.

An uncaught error is logged at `fatal`, and the program exits with code 1. Have something restart it.
