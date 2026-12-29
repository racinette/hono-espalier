import path from 'node:path';
import { contextOf, missingOf } from '../../../../analysis/image.mjs';

export const description = 'the image of the API';
export const guidance = `
\`image\` builds it, in two stages: the first builds \`src/\` into \`dist/\`, and the
second is Node of one exact version with the packages the API runs with and no other, \`configs/\` and
\`dist/\`. It runs as the user \`node\`, never as root, and it is the API.

It has no setting and no address: a deployment says \`ENVIRONMENT\`, the file of \`configs/\` it runs by, and
what \`src/envs/\` says of each program. With \`OTEL_EXPORTER_OTLP_ENDPOINT\` it traces what it does, to the
collector that names. The port it exposes is that of \`configs/production.json\`.

Its Node, in both stages, is the one \`.nvmrc\` says where present, which the workflow verifies on and a
developer runs, and one \`engines\` of \`package.json\` allows: they change together.

What it copies is in the folder \`image\` of \`package.json\` builds from, the last word of its \`docker build\`, and
\`Dockerfile.dockerignore\` lets it in. In a workspace that folder is the root, which has the lockfile, so every
path here is from there.
`;

export async function lint({ root, read, emit }) {
  const lines = (await read()).split('\n');
  const said = (instruction) =>
    lines
      .filter((line) => line.startsWith(`${instruction} `))
      .map((line) => line.slice(instruction.length + 1).trim());
  const bases = said('FROM').map((base) => base.replace(/ AS \w+$/, ''));
  const from = bases.at(-1);
  if (bases.some((base) => !/^node:\d+\.\d+\.\d+(-[\w.]+)?$/.test(base)))
    emit({
      code: 'image-base',
      message: `Each stage is made FROM Node of an exact version, node:24.23.0-alpine, so what is tested is what runs; ${bases.join(', ') || 'nothing'} is not.`,
    });
  else if (new Set(bases).size > 1)
    emit({
      code: 'image-base',
      message: `What builds it is what runs it: every stage is FROM the same image, and these are ${bases.join(', ')}.`,
    });
  if (
    !said('RUN').some((run) =>
      /\b(?:npm run build|pnpm(?:\s+--filter\s+\S+)?\s+(?:run\s+)?build)\b/.test(
        run,
      ),
    ) ||
    !said('COPY').some((copy) => /^--from=\w+ \S*dist \S*dist$/.test(copy))
  )
    emit({
      code: 'image-built',
      message:
        'It runs what is built: a first stage runs build, and the last takes its dist/, `COPY --from=build /api/dist ./dist`.',
    });
  const user = said('USER').at(-1);
  if (user === undefined || /^(root|0)(:|$)/.test(user))
    emit({
      code: 'image-user',
      message: 'It runs as the user node, `USER node`, and never as root.',
    });
  if (
    !said('RUN').some(
      (run) =>
        /npm ci\b.*--omit=dev\b/.test(run) ||
        /pnpm\b.*(?:--prod|deploy\b.*--prod)\b/.test(run),
    )
  )
    emit({
      code: 'image-packages',
      message:
        'It has the production packages of the lockfile alone: `npm ci --omit=dev --ignore-scripts` or `pnpm install --frozen-lockfile --prod --ignore-scripts`.',
    });
  if (
    said('ENTRYPOINT').at(-1) !==
      '["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]' ||
    said('CMD').at(-1) !== '["dist/bin/serve.js"]'
  )
    emit({
      code: 'image-program',
      message:
        'It runs a program with what traces it, `ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]`, and by default the API, `CMD ["dist/bin/serve.js"]`.',
    });
  const manifest = JSON.parse(await read('package.json'));
  const folder = contextOf(manifest.scripts?.image);
  if (folder !== undefined)
    for (const { source, why } of missingOf({
      dockerfile: await read(),
      ignore: await read('docker/Dockerfile.dockerignore').catch(
        () => undefined,
      ),
      folder: path.join(root, folder),
    }))
      emit({
        code: 'image-copy',
        message:
          why === 'none'
            ? `It copies ${source}, which is not in ${folder}, the folder \`image\` of package.json builds from.`
            : `It copies ${source}, which Dockerfile.dockerignore leaves out: let it in, \`!${source}\`.`,
      });
  const [, node] = /^node:(\d+\.\d+\.\d+)/.exec(from ?? '') ?? [];
  if (node !== undefined) {
    const chosen = (await read('.nvmrc').catch(() => '')).trim();
    if (chosen !== '' && chosen !== node)
      emit({
        code: 'image-node',
        message: `It is Node ${node}, and .nvmrc says ${chosen}: what is verified is what runs, so both are one version.`,
      });
    const { engines } = manifest;
    const least = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(engines?.node ?? '');
    const order = (version) =>
      version.reduce((sum, part) => sum * 1000 + Number(part), 0);
    if (!least || order(node.split('.')) < order(least.slice(1)))
      emit({
        code: 'image-node',
        message: `It is Node ${node}, which engines of package.json does not allow: ${engines?.node ?? 'it names none'}.`,
      });
  }
  const { http } = JSON.parse(await read('configs/production.json'));
  if (said('EXPOSE').join() !== String(http.port))
    emit({
      code: 'image-port',
      message: `It exposes the port the API listens on there, http.port of configs/production.json: \`EXPOSE ${http.port}\`.`,
    });
}
