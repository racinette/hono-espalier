import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { breaksOf } from '../../analysis/breaks.mjs';

const order = {
  type: 'object',
  properties: {
    number: { type: 'integer' },
    state: { type: 'string', enum: ['open', 'sent'] },
    lines: {
      type: 'array',
      items: { type: 'object', properties: { item: { type: 'string' } } },
    },
  },
  required: ['number', 'state'],
};
const json = (schema) => ({
  content: { 'application/json': { schema } },
});
const api = ({
  answer = order,
  body = order,
  parameters = [
    { in: 'path', name: 'order', required: true, schema: { type: 'integer' } },
  ],
  responses,
} = {}) => ({
  paths: {
    '/api/orders/{order}': {
      get: {
        parameters,
        responses: responses ?? {
          200: json(answer),
          404: json({ type: 'object' }),
        },
      },
      put: {
        parameters,
        requestBody: { required: true, ...json(body) },
        responses: { 204: {} },
      },
    },
  },
});
const { properties } = order;

describe('what a description breaks', () => {
  test('is nothing where it is as it was, or only adds', () => {
    assert.deepEqual(breaksOf(api(), api()), []);
    const more = {
      ...order,
      properties: { ...properties, note: { type: 'string' } },
    };
    const added = api({ answer: more, body: more });
    assert.deepEqual(breaksOf(api(), added), []);
    assert.deepEqual(
      breaksOf(api(), {
        paths: { ...added.paths, '/api/orders': { get: { responses: {} } } },
      }),
      [],
    );
    const optional = [
      ...api().paths['/api/orders/{order}'].get.parameters,
      { in: 'query', name: 'full' },
    ];
    assert.deepEqual(breaksOf(api(), api({ parameters: optional })), []);
  });

  test('is an endpoint, a status, a parameter or a field that is not there any more', () => {
    const { get } = api().paths['/api/orders/{order}'];
    assert.deepEqual(
      breaksOf(api(), { paths: { '/api/orders/{order}': { get } } }),
      ['PUT /api/orders/{order}: is not there any more'],
    );
    assert.deepEqual(breaksOf(api(), { paths: {} }), [
      'GET /api/orders/{order}: is not there any more',
      'PUT /api/orders/{order}: is not there any more',
    ]);
    assert.deepEqual(
      breaksOf(api(), api({ responses: { 200: json(order) } })),
      ['GET /api/orders/{order}, 404: is not answered any more'],
    );
    assert.deepEqual(breaksOf(api(), api({ parameters: [] })), [
      'GET /api/orders/{order}, path order: is not taken any more',
      'PUT /api/orders/{order}, path order: is not taken any more',
    ]);
    const rest = { number: properties.number, lines: properties.lines };
    assert.deepEqual(
      breaksOf(
        api(),
        api({ answer: { ...order, properties: rest, required: ['number'] } }),
      ),
      ['GET /api/orders/{order}, 200.state: is not there any more'],
    );
    const lines = { type: 'array', items: { type: 'object', properties: {} } };
    assert.deepEqual(
      breaksOf(
        api(),
        api({ body: { ...order, properties: { ...properties, lines } } }),
      ),
      ['PUT /api/orders/{order}, body.lines[].item: is not there any more'],
    );
  });

  test('is what an answer no longer promises, and what is of another type', () => {
    assert.deepEqual(
      breaksOf(api(), api({ answer: { ...order, required: ['number'] } })),
      ['GET /api/orders/{order}, 200.state: may now be left out of the answer'],
    );
    const text = {
      ...order,
      properties: { ...properties, number: { type: 'string' } },
    };
    assert.deepEqual(breaksOf(api(), api({ answer: text })), [
      'GET /api/orders/{order}, 200.number: was "integer", and is "string"',
    ]);
    // What an answer may newly be, of a list of values, is not held against it; what a request may be, is.
    const fewer = {
      ...order,
      properties: { ...properties, state: { type: 'string', enum: ['open'] } },
    };
    assert.deepEqual(breaksOf(api(), api({ answer: fewer })), []);
    assert.deepEqual(breaksOf(api(), api({ body: fewer })), [
      'PUT /api/orders/{order}, body.state: "sent" is not taken any more',
    ]);
  });

  test('is what a request must now have', () => {
    assert.deepEqual(
      breaksOf(
        api(),
        api({ body: { ...order, required: ['number', 'state', 'lines'] } }),
      ),
      ['PUT /api/orders/{order}, body.lines: must now be given'],
    );
    // An answer that promises more breaks nothing.
    assert.deepEqual(
      breaksOf(
        api(),
        api({ answer: { ...order, required: ['number', 'state', 'lines'] } }),
      ),
      [],
    );
    const more = [
      ...api().paths['/api/orders/{order}'].get.parameters,
      { in: 'query', name: 'full', required: true },
    ];
    assert.deepEqual(breaksOf(api(), api({ parameters: more })), [
      'GET /api/orders/{order}, query full: must now be given',
      'PUT /api/orders/{order}, query full: must now be given',
    ]);
  });

  const field = (schema) => ({
    type: 'object',
    properties: { it: schema },
    required: ['it'],
  });
  const inBody = (was, is) =>
    breaksOf(api({ body: field(was) }), api({ body: field(is) })).map((line) =>
      line.replace('PUT /api/orders/{order}, body.it', 'it'),
    );
  const inAnswer = (was, is) =>
    breaksOf(api({ answer: field(was) }), api({ answer: field(is) })).map(
      (line) => line.replace('GET /api/orders/{order}, 200.it', 'it'),
    );
  const text = { type: 'string' };
  const nullable = { type: ['string', 'null'] };

  test('depends on who sends a value: a request may take more, and an answer may give less', () => {
    assert.deepEqual(inBody(text, nullable), []);
    assert.deepEqual(inBody(nullable, text), [
      'it: was ["string","null"], and is "string"',
    ]);
    assert.deepEqual(inAnswer(nullable, text), []);
    assert.deepEqual(inAnswer(text, nullable), [
      'it: was "string", and is ["string","null"]',
    ]);
    assert.deepEqual(inBody({ type: 'integer' }, { type: 'number' }), []);
    assert.deepEqual(inAnswer({ type: 'number' }, { type: 'integer' }), []);
    assert.deepEqual(inBody(text, {}), []);
    assert.deepEqual(inAnswer(text, {}), ['it: was "string", and is anything']);
  });

  test('is a value that a request may not have any more, and none that it may', () => {
    const short = { ...text, maxLength: 5 };
    assert.deepEqual(inBody(text, short), [
      'it: must now have a maxLength of 5',
    ]);
    assert.deepEqual(inBody({ ...text, maxLength: 9 }, short), [
      'it: must now have a maxLength of 5',
    ]);
    assert.deepEqual(inBody(short, { ...text, maxLength: 9 }), []);
    assert.deepEqual(inBody(short, text), []);
    assert.deepEqual(
      inBody({ type: 'integer', minimum: 1 }, { type: 'integer', minimum: 2 }),
      ['it: must now have a minimum of 2'],
    );
    assert.deepEqual(inBody(text, { ...text, pattern: '^a' }), [
      'it: must now have a pattern of "^a"',
    ]);
    assert.deepEqual(inBody(text, { ...text, enum: ['a', 'b'] }), [
      'it: takes only "a", "b" now',
    ]);
    const open = { type: 'object', properties: {} };
    assert.deepEqual(inBody(open, { ...open, additionalProperties: false }), [
      'it: has no fields but those it names any more',
    ]);
    assert.deepEqual(inAnswer(short, text), []);
  });

  test('is what an answer always was, and is not', () => {
    const code = (...values) => ({ ...text, enum: values });
    assert.deepEqual(inAnswer(code('notFound'), code('missing')), [
      'it: is not "notFound" any more',
    ]);
    assert.deepEqual(inAnswer(code('a', 'b'), text), [
      'it: is not one of a list of values any more',
    ]);
    assert.deepEqual(inAnswer(code('a'), code('a', 'b')), []);
    assert.deepEqual(
      inAnswer({ ...text, format: 'date-time' }, { ...text, format: 'date' }),
      ['it: has not a format of "date-time" any more'],
    );
    const map = (each) => ({
      type: 'object',
      additionalProperties: each,
    });
    assert.deepEqual(inAnswer(map(text), map({ type: 'integer' })), [
      'it.*: was "string", and is "integer"',
    ]);
  });

  test('is found in the form it is of, where a value has several', () => {
    const form = (kind, more = {}, required = ['kind']) => ({
      type: 'object',
      properties: { kind: { ...text, enum: [kind] }, ...more },
      required,
    });
    const [card, cash] = [form('card', { last: text }), form('cash')];
    const was = { anyOf: [card, cash] };
    const grown = form('card', { last: text, bank: text });
    assert.deepEqual(inAnswer(was, { oneOf: [cash, grown] }), []);
    assert.deepEqual(inBody(was, { anyOf: [cash, grown, form('coin')] }), []);
    assert.deepEqual(inAnswer(was, { anyOf: [form('card'), cash] }), [
      'it (kind "card").last: is not there any more',
    ]);
    assert.deepEqual(inBody(was, { anyOf: [cash] }), [
      'it: kind "card" is not taken any more',
    ]);
    assert.deepEqual(inAnswer(was, { anyOf: [cash] }), []);
    assert.deepEqual(inAnswer(cash, was), ['it: may now be kind "card"']);
    assert.deepEqual(inAnswer(text, { anyOf: [text, { type: 'null' }] }), [
      'it: may now be "null"',
    ]);
    const both = (...all) => ({ allOf: all });
    assert.deepEqual(
      inAnswer(both(card, field(text)), both(card, field({ type: 'integer' }))),
      ['it.it: was "string", and is "integer"'],
    );
  });

  test('is found in a schema that is named, and in one that holds itself', () => {
    const named = (label) => ({
      ...api({ answer: { $ref: '#/components/schemas/Node' } }),
      components: {
        schemas: {
          Node: {
            type: 'object',
            properties: { label, next: { $ref: '#/components/schemas/Node' } },
          },
        },
      },
    });
    assert.deepEqual(breaksOf(named(text), named(text)), []);
    assert.deepEqual(breaksOf(named(text), named({ type: 'integer' })), [
      'GET /api/orders/{order}, 200.label: was "string", and is "integer"',
    ]);
  });

  test('is a type of content, a body and a way in that a caller did without', () => {
    const put = (endpoint) => ({
      paths: { '/api/poster': { put: { responses: {}, ...endpoint } } },
    });
    const content = (...types) =>
      Object.fromEntries(types.map((type) => [type, { schema: text }]));
    const both = {
      requestBody: { content: content('image/png', 'image/jpeg') },
      responses: { 200: { content: content('image/png', 'image/jpeg') } },
    };
    const png = {
      requestBody: { required: true, content: content('image/png') },
      responses: { 200: { content: content('image/png') } },
    };
    assert.deepEqual(breaksOf(put(png), put(both)), []);
    assert.deepEqual(breaksOf(put(both), put(png)), [
      'PUT /api/poster, body: must now be given',
      'PUT /api/poster, body: is not taken as image/jpeg any more',
      'PUT /api/poster, 200: is not answered as image/jpeg any more',
    ]);
    const key = { security: [{ key: [] }] };
    assert.deepEqual(breaksOf(put(key), put({})), []);
    assert.deepEqual(breaksOf(put({}), put(key)), [
      'PUT /api/poster: must now be asked with key',
    ]);
    assert.deepEqual(
      breaksOf(put(key), put({ security: [{ key: [] }, { token: [] }] })),
      [],
    );
  });

  test('is not what a parameter of a path is called, which no caller sees', () => {
    const at = (path, ...names) => ({
      paths: {
        [path]: {
          get: {
            parameters: names.map(([name, type]) => ({
              in: 'path',
              name,
              required: true,
              schema: { type },
            })),
            responses: { 200: {} },
          },
        },
      },
    });
    const was = at(
      '/api/v1/films/{film}/rooms/{room}',
      ['film', 'string'],
      ['room', 'integer'],
    );
    assert.deepEqual(
      breaksOf(
        was,
        at(
          '/api/v1/films/{id}/rooms/{film}',
          ['id', 'string'],
          ['film', 'integer'],
        ),
      ),
      [],
    );
    // What it takes is still compared, by its place.
    assert.deepEqual(
      breaksOf(
        was,
        at(
          '/api/v1/films/{id}/rooms/{no}',
          ['id', 'integer'],
          ['no', 'integer'],
        ),
      ),
      [
        'GET /api/v1/films/{film}/rooms/{room}, path film: was "string", and is "integer"',
      ],
    );
    assert.deepEqual(
      breaksOf(was, at('/api/v1/films/{film}/rooms', ['film', 'string'])),
      ['GET /api/v1/films/{film}/rooms/{room}: is not there any more'],
    );
  });
});
