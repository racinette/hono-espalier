/** What the build of the image is sent, and what its Dockerfile copies of that. */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The folder a `docker build` command sends, from the folder it is run in: its last argument. Undefined for a
 * command that is no `docker build`, or that asks a shell where.
 */
export function contextOf(command = '') {
  if (!/^docker (?:buildx |image )?build\s/.test(command)) return undefined;
  const folder = command
    .trim()
    .split(/\s+/)
    .at(-1)
    .replace(/^(['"])(.*)\1$/, '$2');
  return /[$`)]|^-|^\w+:\/\//.test(folder) ? undefined : folder;
}

/** What each COPY of a Dockerfile takes from the folder that is sent: none of another stage, nor what an ARG names. */
export function copiedBy(dockerfile) {
  return dockerfile
    .replace(/^\s*#.*\n?/gm, '')
    .replace(/\\\n/g, ' ')
    .split('\n')
    .flatMap((line) => {
      const [, said] = /^\s*(?:COPY|ADD)\s+(.*)$/i.exec(line) ?? [];
      if (said === undefined || /(?:^|\s)--from=/.test(said)) return [];
      const rest = said.replace(/^(?:--\S+\s+)*/, '').trim();
      const words = rest.startsWith('[') ? JSON.parse(rest) : rest.split(/\s+/);
      return words.slice(0, -1);
    })
    .filter((source) => !/\$|<<|^\w+:\/\/|^git@/.test(source))
    .map(
      (source) => path.posix.normalize(source).replace(/^\/+|\/+$/g, '') || '.',
    );
}

/** A pattern of a .dockerignore, of a path and of all that is under it. */
const matching = (pattern) =>
  new RegExp(
    `^${pattern
      .split(/(\*\*\/?|\*|\?)/)
      .map((part) =>
        part === '**/'
          ? '(?:.*/)?'
          : part === '**'
            ? '.*'
            : part === '*'
              ? '[^/]*'
              : part === '?'
                ? '[^/]'
                : part.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'),
      )
      .join('')}(?:/.*)?$`,
  );

/** Whether a .dockerignore lets in a path, or something under it: the last line that says anything of it decides. */
export function letsIn(ignore, source) {
  const lines = ignore
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => {
      const isIn = line.startsWith('!');
      const pattern = path.posix
        .normalize(isIn ? line.slice(1).trim() : line)
        .replace(/^\/+|\/+$/g, '');
      return { isIn, pattern };
    });
  const last = lines.findLast(({ pattern }) => matching(pattern).test(source));
  if (last?.isIn ?? true) return true;
  // The folder is left out, but not what a later line lets in of it.
  const under = source === '.' ? '' : `${source}/`;
  return lines
    .slice(lines.indexOf(last) + 1)
    .some(
      ({ isIn, pattern }) =>
        isIn && (pattern.startsWith(under) || pattern.startsWith('**')),
    );
}

/** What the Dockerfile copies that the build does not have, and why: `none`, or `left-out` by the .dockerignore. */
export function missingOf({ dockerfile, ignore, folder }) {
  return [...new Set(copiedBy(dockerfile))].flatMap((source) => {
    const isThere = /[*?[]/.test(source)
      ? globSync(source, { cwd: folder }).length > 0
      : existsSync(path.join(folder, source));
    if (!isThere) return [{ source, why: 'none' }];
    if (/[*?[]/.test(source) || ignore === undefined || letsIn(ignore, source))
      return [];
    return [{ source, why: 'left-out' }];
  });
}

/** The root of the workspace a folder is in, by the file its manager keeps there; undefined where it is in none. */
export function workspaceRootOf(from, manager) {
  for (let folder = path.dirname(from); ; folder = path.dirname(folder)) {
    const has = (file) => existsSync(path.join(folder, file));
    if (
      manager === 'pnpm'
        ? has('pnpm-workspace.yaml')
        : has('package.json') &&
          JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'))
            .workspaces !== undefined
    )
      return folder;
    if (folder === path.dirname(folder)) return undefined;
  }
}
