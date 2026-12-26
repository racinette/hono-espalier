import { breaksOf } from '../../../analysis/breaks.mjs';

export const description = 'the API as it describes itself, generated';
export const guidance = `
Written by \`routes\` and \`openapi\` (\`hono-espalier openapi\`) from the endpoints, after one is added, moved or taken out, or what it takes
or answers has changed. It is what the API serves at \`/api/openapi.json\`, and it is committed so that a change
to what a caller sees is read in the change that makes it.

An endpoint is public where its path has a version, a segment such as \`v1\` in \`/api/v1/films\`. What was public in
the last release, \`lint.released\` of \`espalier.config.yaml\`, has callers, so it grows and breaks nothing:
\`lint\` finds an endpoint that is not there any more, one that was moved out of its version too, what an answer
no longer promises, and what a request must now have or keep to. A new endpoint, a new field of an answer and a
new optional one of a request are free. What has to break goes in the next version, beside the one there is. An
endpoint without a version is private and may change freely, as everything may before the first release.

A break that is meant is a person's to allow, and is then not found again; another break asks again. What
\`lint\` cannot tell is a change of meaning: a field of the same name and type that says something else breaks a
caller too. Nor does it list a value that an answer newly has where it had a list of them.

\`openapi:breaks\` lists what is broken since any commit, of the private endpoints too.
`;

/** Whether an endpoint is public: a segment of its path is a version, `v` and a number. */
const isPublic = (path) => /\/v\d+(?=\/|$)/.test(path);

/** A description with its public endpoints alone. */
const publicOf = (api) => ({
  ...api,
  paths: Object.fromEntries(
    Object.entries(api.paths ?? {}).filter(([path]) => isPublic(path)),
  ),
});

export async function beforeRelease({ change, read, released, emit }) {
  if (change === 'added') return;
  const before = publicOf(JSON.parse(await released.read()));
  if (change === 'deleted') {
    if (Object.keys(before.paths).length > 0)
      emit({
        code: 'api-gone',
        message:
          'Endpoints with a version are released, and this is what their callers rely on.',
      });
    return;
  }
  // An approved break is known again by its key, whatever else of the file changes.
  for (const each of breaksOf(before, JSON.parse(await read())))
    emit({
      code: 'api-breaks',
      key: each,
      message: `${each}. That breaks callers of the last release: it goes in a new version, beside this one.`,
    });
}
