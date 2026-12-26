/**
 * Generates openapi.json from src/app.ts's /api/openapi.json.
 * With --check it writes nothing and fails when the committed file differs.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pino } from 'pino';
import { tsImport } from 'tsx/esm/api';
import { generated } from '../dist/tooling/generated.js';

const root = process.cwd();
const { api } = await tsImport(
  pathToFileURL(path.join(root, 'src/app.ts')).href,
  import.meta.url,
);

// Nothing is handled, so nothing is asked of what a handler is given.
const described = { log: pino({ level: 'silent' }) };
const response = await api(described).request('/api/openapi.json');
if (!response.ok)
  throw new Error(`The API does not describe itself: ${response.status}.`);

await generated('openapi.json', 'openapi', await response.text(), root);
