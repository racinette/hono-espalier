# Releases and approval

Two kinds of change are held back: those that break what was released, and those to the rules themselves.

## What a release is

`lint.released` in `espalier.config.yaml` says:

| Value | A release is |
| --- | --- |
| `v*` | A tag such as `v1.0.0`. New projects have this |
| `my-api@*` | A tag such as `my-api@1.0.0`. New projects made with `--workspace` have this |
| `origin/main` | Every merge. Use it when each one goes live |

Nothing is held before the first release, and `lint` says so. From then on it compares with the last one. CI therefore needs the full history and the tags: `fetch-depth: 0`.

## Public endpoints

An endpoint is **public** when its path has a version, such as `/api/v1/notes`. Others are **private**, for callers that change together with the API, and may change at any time.

Once released, a public endpoint may grow but not break:

| Free | Breaks |
| --- | --- |
| A new endpoint | Removing an endpoint, or moving it out of its version |
| A new field in an answer | Removing a field of an answer, changing its type, or making it optional |
| A new optional parameter or field in a request | A new required one, or removing one |
| A looser limit on a request | A tighter one |
| | Requiring a key where none was needed |

```console
$ pnpm run lint
openapi.json
  error  api-breaks   GET /api/v1/notes/{note}, 200.text: is not there any more. That breaks callers of the last release: it goes in a new version, beside this one.
```

The way out is a new version: add `/api/v2/notes/{note}` and leave the first as it is.

Two things are not found: a field that keeps its name and type but changes meaning, and a new value in an answer's list of values.

To list every break since any commit, private endpoints included:

```sh
pnpm run openapi:breaks v1.0.0
```

## Migrations

In a project with its own migrations, one that was released does not change (`migration-released`). It has run somewhere, so write a new one.

## What needs approval

Files marked 🔒 in `AGENTS.md` change only with a person's approval. In a new project they are:

- the rules in `espalier/`, except declarations of endpoints and notes on migrations
- `espalier.config.yaml` and `.espalierignore`
- the versions of `hono-espalier` and `espalier`
- `eslint.config.js` and `tsconfig.json`
- the commit hook and the CI workflow

This keeps a coding agent, or anyone in a hurry, from passing a check by loosening it. A project decides what it holds, with `needsApproval` in the modules of `espalier/`; `espalier help approval` explains it.

## Allow a change

```sh
pnpm run architecture:unlock
```

The next commit may then change what needs approval or break what was released. The permission ends with that commit. **This is for a person to run**, not for an agent or a script.

A pull request is also compared with its target branch, in the `locks` job of `verify.yml`. That job knows nothing of the unlock, so it fails on an approved change too, and whoever merges decides.

## Release

1. Review what callers will notice, with every break since the last release, including those that were allowed:

   ```sh
   pnpm run lint --base v1.0.0      # npm run lint -- --base v1.0.0
   ```

2. Run `verify`.
3. Tag the commit and push the tag:

   ```sh
   git tag v1.1.0 && git push origin v1.1.0
   ```

Deploying is up to you: see [Running in production](production.md).
