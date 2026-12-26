import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const loaded = new Map();

async function schemaOf(root) {
  let promise = loaded.get(root);
  if (promise === undefined) {
    const file = pathToFileURL(path.join(root, 'src/config.ts')).href;
    promise = tsImport(file, import.meta.url).then((mod) => mod.configSchema);
    loaded.set(root, promise);
  }
  return promise;
}

export const abstract = true;
export const description = 'the settings of an environment';

export async function lint({ root, read, emit }) {
  let settings;
  try {
    settings = JSON.parse(await read());
  } catch {
    return emit({ code: 'config', message: 'It is not JSON.' });
  }
  const configSchema = await schemaOf(root);
  const { error } = configSchema.safeParse(settings);
  for (const { path: issuePath, message } of error?.issues ?? [])
    emit({
      code: 'config',
      message: `${issuePath.join('.') || 'The file'}: ${message} src/config.ts says what a setting is.`,
    });
}
