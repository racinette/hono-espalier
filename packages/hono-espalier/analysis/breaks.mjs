/**
 * What a change of the API's description breaks for whoever calls it: what was there and is not any more, what
 * an answer no longer promises, and what a request must now have. What is only added breaks nothing, and is
 * not listed.
 *
 * Each is a line that names the place and what became of it, and nothing else that may change: a break that is
 * approved is known again by its line, so another wording asks again for each.
 *
 * It holds the shape of an answer and not every value in it. A value its list did not have, or a wider bound,
 * is not listed: a caller is to expect values it does not know.
 */

const METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
];
const JSON_TYPE = 'application/json';

/** What is read of a description, which is JSON: an object as one, and anything else as one with nothing. */
const partOf = (json) =>
  typeof json === 'object' && json !== null && !Array.isArray(json) ? json : {};
const listOf = (json) => (Array.isArray(json) ? json : []);
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const written = (json) => JSON.stringify(json) ?? 'anything';

/** A schema with what it names by `$ref` in its place, and all of `allOf` as one. */
function whole(api, schema) {
  let part = partOf(schema);
  for (const met = new Set(); typeof part.$ref === 'string';) {
    if (met.has(part.$ref)) return {};
    met.add(part.$ref);
    part = partOf(
      part.$ref
        .replace(/^#\//, '')
        .split('/')
        .reduce((at, name) => partOf(at)[name], api),
    );
  }
  if (part.allOf === undefined) return part;
  const { allOf, ...own } = part;
  return [...listOf(allOf).map((each) => whole(api, each)), own].reduce(
    (all, each) => ({
      ...all,
      ...each,
      ...((all.properties ?? each.properties) !== undefined && {
        properties: { ...partOf(all.properties), ...partOf(each.properties) },
      }),
      ...((all.required ?? each.required) !== undefined && {
        required: [...listOf(all.required), ...listOf(each.required)],
      }),
    }),
    {},
  );
}

/** The schemas a value may be of, where there are several. */
const formsOf = (schema) =>
  Array.isArray(schema.anyOf ?? schema.oneOf)
    ? listOf(schema.anyOf ?? schema.oneOf)
    : undefined;

const typesOf = ({ type }) =>
  type === undefined ? undefined : Array.isArray(type) ? type : [type];

/** The values a schema lists, one with `const`. */
const valuesOf = (schema) =>
  'const' in schema
    ? [schema.const]
    : Array.isArray(schema.enum)
      ? listOf(schema.enum)
      : undefined;

/** Those of `few` that `many`, or anything where there is none, does not hold. */
const beyond = (few, many) =>
  many === undefined
    ? []
    : few.filter(
        (one) =>
          !many.some(
            (each) =>
              same(each, one) || (one === 'integer' && each === 'number'),
          ),
      );

/** What tells a form from its others: the fields that have one value each, and otherwise its type. */
const nameOf = (form) => {
  const constant = Object.entries(partOf(form.properties)).flatMap(
    ([name, field]) => {
      const values = valuesOf(partOf(field));
      return values?.length === 1 ? [`${name} ${written(values[0])}`] : [];
    },
  );
  return constant.length > 0
    ? constant.join(', ')
    : written(valuesOf(form) ?? form.type);
};

const LEAST = ['minimum', 'exclusiveMinimum', 'minLength', 'minItems'];
const MOST = ['maximum', 'exclusiveMaximum', 'maxLength', 'maxItems'];

/** What a value sent must now keep to, that it did not have to. */
const narrower = (where, before, after) => [
  ...[...LEAST, ...MOST].flatMap((bound) => {
    const [was, is] = [before[bound], after[bound]];
    if (typeof is !== 'number') return [];
    const kept =
      typeof was === 'number' &&
      (LEAST.includes(bound) ? is <= was : is >= was);
    return kept ? [] : [`${where}: must now have a ${bound} of ${String(is)}`];
  }),
  ...['pattern', 'format', 'multipleOf', 'uniqueItems'].flatMap((form) =>
    after[form] === undefined ||
    after[form] === false ||
    same(before[form], after[form])
      ? []
      : [`${where}: must now have a ${form} of ${written(after[form])}`],
  ),
];

/** What of a schema is another than it was, in a way that breaks: `asked` for what a caller sends, or else what it is sent. */
function schemaBreaks(sides, where, was, is, asked, met = []) {
  // A schema that holds itself is compared once.
  const pair = `${String(partOf(was).$ref)} ${String(partOf(is).$ref)}`;
  const named = partOf(was).$ref !== undefined || partOf(is).$ref !== undefined;
  if (named && met.includes(pair)) return [];
  const inside = named ? [...met, pair] : met;
  const breaks = (at, one, other) =>
    schemaBreaks(sides, at, one, other, asked, inside);
  const [before, after] = [whole(sides.before, was), whole(sides.after, is)];

  const [forms, now] = [formsOf(before), formsOf(after)];
  if (forms !== undefined || now !== undefined) {
    // What was taken still is, by one of the forms there are, and what is given is one of those there were.
    const [had, has] = [forms ?? [before], now ?? [after]];
    const [held, by] = asked ? [had, has] : [has, had];
    const between = (one, other) =>
      asked ? breaks(where, one, other) : breaks(where, other, one);
    const formName = (form) =>
      nameOf(whole(asked ? sides.before : sides.after, form));
    const otherName = (form) =>
      nameOf(whole(asked ? sides.after : sides.before, form));
    return held
      .filter((one) => by.every((other) => between(one, other).length > 0))
      .flatMap((one) => {
        const name = formName(one);
        const alike = by.filter((other) => otherName(other) === name);
        const [other] = alike;
        if (alike.length === 1)
          return asked
            ? breaks(`${where} (${name})`, one, other)
            : breaks(`${where} (${name})`, other, one);
        return [
          asked
            ? `${where}: ${name} is not taken any more`
            : `${where}: may now be ${name}`,
        ];
      });
  }

  const [types, typesNow] = [typesOf(before), typesOf(after)];
  const others = asked
    ? types === undefined
      ? (typesNow ?? [])
      : beyond(types, typesNow)
    : typesNow === undefined
      ? (types ?? [])
      : beyond(typesNow, types);
  if (others.length > 0)
    return [
      `${where}: was ${written(before.type)}, and is ${written(after.type)}`,
    ];

  const required = (schema) => listOf(schema.required);
  const [had, has] = [partOf(before.properties), partOf(after.properties)];
  const [values, valuesNow] = [valuesOf(before), valuesOf(after)];
  const [rest, restNow] = [
    before.additionalProperties,
    after.additionalProperties,
  ];
  const isSchema = (json) =>
    typeof json === 'object' && json !== null && Object.keys(json).length > 0;
  const [places, placesNow] = [
    listOf(before.prefixItems),
    listOf(after.prefixItems),
  ];
  return [
    ...(asked
      ? values === undefined
        ? valuesNow === undefined
          ? []
          : [
              `${where}: takes only ${valuesNow.map((each) => written(each)).join(', ')} now`,
            ]
        : beyond(values, valuesNow).map(
            (value) => `${where}: ${written(value)} is not taken any more`,
          )
      : values === undefined
        ? []
        : valuesNow === undefined
          ? [`${where}: is not one of a list of values any more`]
          : values.length === 1 && beyond(values, valuesNow).length === 1
            ? [`${where}: is not ${written(values[0])} any more`]
            : []),
    ...(asked
      ? narrower(where, before, after)
      : before.format === undefined || same(before.format, after.format)
        ? []
        : [`${where}: has not a format of ${written(before.format)} any more`]),
    ...Object.keys(had).flatMap((name) => {
      const at = `${where}.${name}`;
      if (!(name in has)) return [`${at}: is not there any more`];
      if (
        !asked &&
        required(before).includes(name) &&
        !required(after).includes(name)
      )
        return [`${at}: may now be left out of the answer`];
      return breaks(at, had[name], has[name]);
    }),
    ...(asked
      ? required(after)
          .filter((name) => !required(before).includes(name))
          .map((name) => `${where}.${String(name)}: must now be given`)
      : []),
    ...(restNow === false && (asked ? rest !== false : isSchema(rest))
      ? [`${where}: has no fields but those it names any more`]
      : isSchema(asked ? restNow : rest)
        ? breaks(`${where}.*`, partOf(rest), partOf(restNow))
        : []),
    ...((asked ? after : before).items === undefined
      ? []
      : breaks(`${where}[]`, before.items, after.items)),
    ...places.flatMap((place, index) => {
      const at = `${where}[${String(index)}]`;
      return index < placesNow.length
        ? breaks(at, place, placesNow[index])
        : [`${at}: is not there any more`];
    }),
    ...(asked
      ? placesNow
          .slice(places.length)
          .map(
            (_, index) =>
              `${where}[${String(places.length + index)}]: must now be given`,
          )
      : []),
  ];
}

const contentOf = (holder) => partOf(partOf(holder).content);

/** What breaks of a body, in each of the types of content it has. */
function bodyBreaks(sides, where, before, after, asked) {
  return Object.keys(before).flatMap((type) =>
    type in after
      ? schemaBreaks(
          sides,
          type === JSON_TYPE ? where : `${where} (${type})`,
          partOf(before[type]).schema,
          partOf(after[type]).schema,
          asked,
        )
      : [
          `${where}: is not ${asked ? 'taken' : 'answered'} as ${type} any more`,
        ],
  );
}

/** The ways to be let in, each the names of what a caller has; one of nothing where anyone is. */
const waysIn = (api, endpoint) => {
  const ways = listOf(endpoint.security ?? api.security);
  return ways.length === 0
    ? [[]]
    : ways.map((way) => Object.keys(partOf(way)).sort());
};

function endpointBreaks(sides, where, before, after) {
  const named = (endpoint) =>
    new Map(
      listOf(endpoint.parameters).map((each) => {
        const { in: place, name } = partOf(each);
        return [`${String(place)} ${String(name)}`, partOf(each)];
      }),
    );
  const [had, has] = [named(before), named(after)];
  const [took, takes] = [partOf(before.requestBody), partOf(after.requestBody)];
  const [gave, gives] = [partOf(before.responses), partOf(after.responses)];
  const isEmpty = (part) => Object.keys(part).length === 0;
  const [ways, waysNow] = [
    waysIn(sides.before, before),
    waysIn(sides.after, after),
  ];
  return [
    ...(ways.every((way) =>
      waysNow.some((now) => now.every((name) => way.includes(name))),
    )
      ? []
      : [
          `${where}: must now be asked with ${waysNow.map((way) => way.join(' and ')).join(', or ')}`,
        ]),
    ...[...had].flatMap(([name, parameter]) => {
      const now = has.get(name);
      return now === undefined
        ? [`${where}, ${name}: is not taken any more`]
        : schemaBreaks(
            sides,
            `${where}, ${name}`,
            parameter.schema,
            now.schema,
            true,
          );
    }),
    ...[...has]
      .filter(
        ([name, { required }]) =>
          required === true && had.get(name)?.required !== true,
      )
      .map(([name]) => `${where}, ${name}: must now be given`),
    ...(isEmpty(contentOf(takes)) && !isEmpty(contentOf(took))
      ? [`${where}, body: is not taken any more`]
      : [
          ...(takes.required === true && took.required !== true
            ? [`${where}, body: must now be given`]
            : []),
          ...bodyBreaks(
            sides,
            `${where}, body`,
            contentOf(took),
            contentOf(takes),
            true,
          ),
        ]),
    ...Object.keys(gave).flatMap((status) => {
      if (!(status in gives))
        return [`${where}, ${status}: is not answered any more`];
      const [was, is] = [contentOf(gave[status]), contentOf(gives[status])];
      return !isEmpty(was) && isEmpty(is)
        ? [`${where}, ${status}: has no body any more`]
        : bodyBreaks(sides, `${where}, ${status}`, was, is, false);
    }),
  ];
}

/** A path as its callers see it: where its parameters are, and not what they are called. */
const shapeOf = (path) => path.replace(/\{[^{}]*\}/g, '{}');
const parametersOf = (path) =>
  [...path.matchAll(/\{([^{}]*)\}/g)].map(([, name]) => name);

/** An endpoint with the parameters of its path called as they are in another path of the same shape. */
function calledAs(endpoint, path, other) {
  const [names, others] = [parametersOf(path), parametersOf(other)];
  return {
    ...endpoint,
    parameters: listOf(endpoint.parameters).map((each) => {
      const parameter = partOf(each);
      const place = names.indexOf(parameter.name);
      return parameter.in === 'path' && place !== -1
        ? { ...parameter, name: others[place] }
        : each;
    }),
  };
}

/** Each thing the description `after` breaks of what `before` says, as a line; none where it only adds. */
export function breaksOf(before, after) {
  const sides = { before: partOf(before), after: partOf(after) };
  const [had, has] = [partOf(sides.before.paths), partOf(sides.after.paths)];
  const byShape = new Map(
    Object.keys(has).map((path) => [shapeOf(path), path]),
  );
  return Object.keys(had).flatMap((path) => {
    const pathNow = path in has ? path : (byShape.get(shapeOf(path)) ?? path);
    return METHODS.filter((method) => method in partOf(had[path])).flatMap(
      (method) => {
        const where = `${method.toUpperCase()} ${path}`;
        const now = partOf(has[pathNow])[method];
        return now === undefined
          ? [`${where}: is not there any more`]
          : endpointBreaks(
              sides,
              where,
              partOf(partOf(had[path])[method]),
              calledAs(partOf(now), pathNow, path),
            );
      },
    );
  });
}
