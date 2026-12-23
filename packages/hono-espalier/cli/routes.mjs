/**
 * Generates src/routes.gen.ts from src/routes/**\/route.ts.
 * With --check it writes nothing and fails when the committed file differs.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { generated } from '../dist/tooling/generated.js';
import { routeTable } from '../dist/tooling/route-table.js';

const root = process.cwd();
const routesDir = path.join(root, 'src/routes');
const folders = existsSync(routesDir)
  ? readdirSync(routesDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name === 'route.ts')
      .map((entry) =>
        path.relative(routesDir, entry.parentPath).split(path.sep).join('/'),
      )
  : [];

await generated('src/routes.gen.ts', 'routes', routeTable(folders), root);
