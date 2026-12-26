import { requireImports } from '../../../../analysis/checks.mjs';
import { sourceOf } from '../../../../analysis/source.mjs';

export async function lint(ctx) {
  requireImports(
    ctx,
    await sourceOf(ctx),
    {
      values: [],
      types: [
        'src/clients/*/types.ts',
        'src/config.ts',
        'src/database/types.ts',
        'src/envs/*.ts',
      ],
      packages: [],
      packageTypes: ['pino', 'zod', 'hono-espalier/programs'],
    },
    'It is of the connection, the log, the clients, the settings and what a program measures, each by its type.',
  );
}
