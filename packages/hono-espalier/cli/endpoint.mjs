/**
 * Adds an endpoint, declared, with its files and its test to fill in, and writes what is generated of it:
 *   hono-espalier endpoint 'GET /api/v1/films/{film}' ['what it is for'] [--with <file>]...
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE =
  "Usage: hono-espalier endpoint '<METHOD> /api/<path>' ['what it is for'] [--with <file>]...";
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const refuse = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};

const root = process.cwd();
const args = process.argv.slice(2);
const said = [];
const optional = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--help' || args[i] === '-h') {
    process.stdout.write(`${USAGE}\n`);
    process.exit(0);
  } else if (args[i] === '--with' && args[i + 1] !== undefined)
    optional.push('--with', args[++i]);
  else if (args[i].startsWith('-'))
    refuse(`Unknown argument: ${args[i]}\n${USAGE}`);
  else said.push(args[i]);
}
const [endpoint = '', purpose = 'TODO: what it is for', ...others] = said;
const [, method, url] = /^(\S+)\s+(\/\S*)$/.exec(endpoint) ?? [];
if (method === undefined || others.length > 0) refuse(USAGE);
if (!METHODS.includes(method))
  refuse(`${method} is no method of an endpoint: it is ${METHODS.join(', ')}.`);

const steps = url
  .slice(1)
  .split('/')
  .map((step) => step.replace(/^\{(.*)\}$/, '[$1]'));
if (steps[0] !== 'api' || steps.length < 2)
  refuse(`An endpoint is under /api/, and ${url} is not.`);
for (const step of steps)
  if (!/^([a-z][a-z0-9]*(-[a-z0-9]+)*|\[[a-z][A-Za-z0-9]*\])$/.test(step))
    refuse(
      `"${step}" is a part of the URL: write it as to-send, or as a parameter, {order}.`,
    );

if (!existsSync(path.join(root, 'espalier.config.yaml')))
  refuse(
    'There is no espalier.config.yaml here: run it in the folder of the project.',
  );

const folder = ['src/routes', ...steps, method].join('/');
const test = `test/unit/${folder.slice('src/'.length)}/route.test.ts`;
// A name in brackets is one of its own in the espalier, and no pattern, in quotes.
const declaration = [
  'espalier/src/routes',
  ...steps.map((step) => (step.startsWith('[') ? `'${step}'` : step)),
  method,
  'ESPALIER.mjs',
].join('/');
for (const file of [folder, test, declaration])
  if (existsSync(path.join(root, file))) refuse(`${file} is there already.`);

const run = (bin, ...given) =>
  spawnSync(process.execPath, [bin, ...given], {
    cwd: root,
    encoding: 'utf8',
  });
const espalier = path.resolve(
  path.dirname(fileURLToPath(import.meta.resolve('espalier'))),
  'cli.js',
);
const cli = fileURLToPath(new URL('bin.mjs', import.meta.url));

/** The nearest folder of a file that is not there yet, or the file itself: what goes where it is taken back. */
function firstNew(file) {
  let made = file;
  while (!existsSync(path.join(root, path.dirname(made))))
    made = path.dirname(made);
  return made;
}
const made = [declaration, folder, test].map(firstNew);

mkdirSync(path.join(root, path.dirname(declaration)), { recursive: true });
writeFileSync(
  path.join(root, declaration),
  `export const instanceOf = '[segment]+';\nexport const description = ${written(purpose)};\n`,
);
/** The files of its folder that its route imports and that are not there, as one of its queries is optional. */
const imported = () =>
  [
    ...readFileSync(path.join(root, folder, 'route.ts'), 'utf8').matchAll(
      /from '\.\/([\w-]+)\.js'/g,
    ),
  ]
    .map(([, name]) => `${folder}/${name}.ts`)
    .filter((file) => !existsSync(path.join(root, file)))
    .map((file) => [file]);
make([`${folder}/`, ...optional]);
for (const given of imported()) make(given);
make([test]);

function make(given) {
  const { status, stdout, stderr } = run(espalier, 'create', ...given);
  if (status === 0) return;
  // An endpoint is there whole or not at all.
  for (const each of made)
    rmSync(path.join(root, each), { recursive: true, force: true });
  refuse(`Nothing was made.\n${stdout}${stderr}`.trimEnd());
}

process.stdout.write(
  `${method} ${url} is to be filled in:\n  ${declaration}\n  ${folder}/\n  ${test}\n`,
);
for (const [name, ...command] of [
  ['routes', cli, 'routes'],
  ['openapi', cli, 'openapi'],
  ['guidance', espalier, 'build'],
]) {
  const { status, stdout, stderr } = run(...command);
  if (status !== 0) {
    process.stderr.write(
      `${stdout}${stderr}\nThe endpoint is there, and \`${name}\` did not run: mend what it says, then run routes, openapi and guidance.\n`,
    );
    process.exit(1);
  }
}
process.stdout.write(
  'src/routes.gen.ts, openapi.json and the AGENTS.md files have it.\n',
);

/** A text as Prettier writes it: in the quotes that need the fewest escapes. */
function written(text) {
  const quoted = JSON.stringify(text);
  return text.includes("'")
    ? quoted
    : `'${quoted.slice(1, -1).replaceAll('\\"', '"')}'`;
}
