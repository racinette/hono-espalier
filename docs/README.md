# hono-espalier documentation

`hono-espalier` is a framework for HTTP APIs in TypeScript. [Hono](https://hono.dev) serves them, [Zod](https://zod.dev) describes what they take and answer, and [Espalier](https://www.npmjs.com/package/espalier) checks that every file is where it belongs and does what a file of its kind should.

**New here?** Read [Getting started](getting-started.md), then [Concepts](concepts.md).

| Guide | What it covers |
| --- | --- |
| [Getting started](getting-started.md) | Make a project, add a table and two endpoints, test and run them |
| [Concepts](concepts.md) | The project layout, the rule trees, the generated files |
| [Endpoints](endpoints.md) | Parameters, bodies, answers, errors, files, server-sent events |
| [Middlewares](middlewares.md) | Authentication, rate limits, transactions, and how they change a handler's context |
| [Database](database.md) | PostgreSQL through Kysely: migrations, types, queries, transactions |
| [Services and settings](services-and-settings.md) | Clients of other services, `configs/`, environment variables, programs |
| [Testing](testing.md) | Unit tests, integration tests, and the helpers for both |
| [Client schemas](client-schemas.md) | Using the API's schemas in a browser or another program |
| [Releases and approval](releases.md) | Public endpoints, breaking changes, and what a person must approve |
| [Running in production](production.md) | The image, health checks, logs, metrics, traces, shutdown |
| [Adopting it in an existing project](adopting.md) | `adopt`, and moving the source over |

| Reference | |
| --- | --- |
| [Command line](reference/cli.md) | Every `hono-espalier` command and the scripts of a project |
| [Package exports](reference/api.md) | Every import path and what it exports |

For a full API that uses all of this, read [`examples/cinema`](../examples/cinema/README.md). To work on the framework itself, read [CONTRIBUTING](../CONTRIBUTING.md).
