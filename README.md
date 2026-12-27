# hono-espalier

A framework for HTTP APIs in TypeScript whose structure is checked, not just agreed on. [Hono](https://hono.dev) serves the API, [Zod](https://zod.dev) describes what it takes and answers, and [Espalier](https://www.npmjs.com/package/espalier) checks every file against the architecture. PostgreSQL, through [Kysely](https://kysely.dev), is optional.

```sh
npx hono-espalier init my-api --with-migrations
```

**[Get started](docs/getting-started.md)** · [Documentation](docs/README.md) · [Example API](examples/cinema/README.md) · [Contributing](CONTRIBUTING.md)

## This repository

| | |
| --- | --- |
| [`packages/hono-espalier`](packages/hono-espalier/README.md) | The npm package: runtime, command line, presets and rule trees |
| [`examples/cinema`](examples/cinema/README.md) | A full API built on it |
| [`docs`](docs/README.md) | The documentation |

```sh
pnpm install
pnpm run build
pnpm run check     # everything that needs no service
pnpm run verify    # with the integration tests, which need Docker
```

[CONTRIBUTING](CONTRIBUTING.md) explains the code, and how a version is released.

## License

[MIT](LICENSE)
