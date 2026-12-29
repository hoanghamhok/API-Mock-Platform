import assert from 'node:assert/strict';
import test from 'node:test';
import Ajv from 'ajv';
import { assertOpenApiDocument, buildMockRoutes } from './mock-routes';
import { lookupRef } from './refs';
import { sampleFromSchema } from './sample';
import { toValidationSchema } from './validation-schema';

const accepts = (schema: unknown, document: object, value: unknown) =>
  new Ajv({ strict: false }).validate(toValidationSchema(schema, document as never)!, value);

test('lookupRef reads escaped names and refuses other files', () => {
  const document = { paths: { '/a/b': { get: 'found' } } };

  assert.equal(lookupRef('#/paths/~1a~1b/get', document), 'found');
  assert.equal(lookupRef('#/paths/%2Fa/get', document), undefined);
  assert.equal(lookupRef('other.yaml#/Pet', document), undefined);
  assert.equal(lookupRef('#/paths/constructor', document), undefined);
});

test('sampleFromSchema prefers what the author wrote', () => {
  assert.equal(sampleFromSchema({ type: 'string', example: 'Milo' }, {}), 'Milo');
  assert.equal(sampleFromSchema({ type: 'string', default: 'a', enum: ['b', 'a'] }, {}), 'a');
  assert.equal(sampleFromSchema({ type: 'string', enum: ['open', 'closed'] }, {}), 'open');
});

test('sampleFromSchema stays inside the limits', () => {
  const schema = {
    type: 'object',
    properties: {
      code: { type: 'string', minLength: 8 },
      short: { type: 'string', maxLength: 3 },
      from: { type: 'integer', minimum: 10 },
      above: { type: 'integer', minimum: 10, exclusiveMinimum: true },
      tags: { type: 'array', minItems: 2, items: { type: 'string' } },
      prices: { type: 'object', additionalProperties: { type: 'number' } },
      nickname: { type: ['string', 'null'] },
    },
  };

  assert.deepEqual(sampleFromSchema(schema, {}), {
    code: 'stringxx',
    short: 'str',
    from: 10,
    above: 11,
    tags: ['string', 'string'],
    prices: { key: 1 },
    nickname: 'string',
  });
});

test('sampleFromSchema leaves out what the other side owns', () => {
  const user = {
    type: 'object',
    properties: {
      id: { type: 'integer', readOnly: true },
      name: { type: 'string' },
      password: { type: 'string', writeOnly: true },
    },
  };

  assert.deepEqual(sampleFromSchema(user, {}, 'response'), { id: 1, name: 'string' });
  assert.deepEqual(sampleFromSchema(user, {}, 'request'), { name: 'string', password: 'string' });
});

test('sampleFromSchema ends on schemas that contain themselves or grow without limit', () => {
  const tree = {
    type: 'object',
    properties: { children: { type: 'array', items: { $ref: '#/Tree' } } },
  };
  assert.deepEqual(sampleFromSchema({ $ref: '#/Tree' }, { Tree: tree }), { children: [] });

  // Every level uses the next one ten times: 10^10 values if nothing stopped it.
  const bomb = Object.fromEntries(
    Array.from({ length: 10 }, (_, level) => [
      `L${level}`,
      {
        type: 'object',
        properties: Object.fromEntries(
          Array.from({ length: 10 }, (_, index) => [`p${index}`, { $ref: `#/L${level + 1}` }]),
        ),
      },
    ]),
  );
  assert.ok(sampleFromSchema({ $ref: '#/L0' }, bomb));
});

test('toValidationSchema brings along the schemas behind $ref', () => {
  const document = {
    components: {
      schemas: {
        Node: {
          type: 'object',
          required: ['name'],
          properties: { name: { type: 'string' }, next: { $ref: '#/components/schemas/Node' } },
        },
      },
    },
  };
  const node = { $ref: '#/components/schemas/Node' };

  assert.equal(accepts(node, document, { name: 'a', next: { name: 'b' } }), true);
  assert.equal(accepts(node, document, { name: 'a', next: {} }), false);
  assert.throws(() => toValidationSchema({ $ref: '#/nope' }, document), /Cannot find "#\/nope"/);
});

test('toValidationSchema understands the keywords of OpenAPI 3.0', () => {
  const price = { type: 'number', minimum: 0, exclusiveMinimum: true };
  assert.equal(accepts(price, {}, 0), false);
  assert.equal(accepts(price, {}, 0.5), true);
  assert.equal(accepts({ type: 'string', nullable: true }, {}, null), true);
  assert.equal(accepts({ allOf: [{ type: 'object' }], nullable: true }, {}, null), true);

  const withServerId = {
    type: 'object',
    required: ['id', 'name'],
    properties: { id: { type: 'integer', readOnly: true }, name: { type: 'string' } },
  };
  assert.equal(accepts(withServerId, {}, { name: 'a' }), true);
  assert.equal(accepts(withServerId, {}, { id: 1 }), false);
});

test('toValidationSchema does not confuse a field name with a keyword', () => {
  const schema = {
    type: 'object',
    required: ['nullable'],
    properties: {
      nullable: { type: 'boolean' },
      $id: { type: 'string' },
      items: { type: 'array' },
    },
  };

  assert.equal(accepts(schema, {}, { nullable: true, $id: 'x', items: [] }), true);
  assert.equal(accepts(schema, {}, { nullable: 'yes' }), false);
  assert.equal(accepts(schema, {}, { nullable: true, $id: 5 }), false);
});

test('buildMockRoutes picks the success response and keeps the others as scenarios', () => {
  const json = (media: object) => ({ content: { 'application/json': media } });
  const [route] = buildMockRoutes({
    paths: {
      'x-note': {},
      '/orders': {
        parameters: [],
        post: {
          responses: {
            400: json({ example: { error: 'bad' } }),
            default: json({ example: { error: 'other' } }),
            '2XX': json({
              examples: { paid: { value: { paid: true } }, free: { value: { paid: false } } },
            }),
          },
        },
      },
    },
  });

  assert.equal(route.statusCode, 200);
  assert.deepEqual(route.responseBody, { paid: true });
  assert.deepEqual(
    route.scenarios.map(({ name, statusCode }) => [name, statusCode]),
    [
      ['400', 400],
      ['default', 500],
      ['2XX', 200],
      ['paid', 200],
      ['free', 200],
    ],
  );
});

test('buildMockRoutes answers 200 when nothing is documented', () => {
  const routes = buildMockRoutes({
    paths: { '/a': { get: {} }, '/b': { get: { responses: { default: {} } } } },
  });

  assert.deepEqual(
    routes.map(({ statusCode, responseBody }) => [statusCode, responseBody]),
    [
      [200, {}],
      [200, {}],
    ],
  );
});

test('assertOpenApiDocument explains what is wrong', () => {
  assert.throws(() => assertOpenApiDocument(null), /openapi: 3/);
  assert.throws(() => assertOpenApiDocument({ swagger: '2.0', paths: {} }), /openapi: 3/);
  assert.throws(() => assertOpenApiDocument({ openapi: '3.1.0' }), /no "paths"/);
  assert.doesNotThrow(() => assertOpenApiDocument({ openapi: 3, paths: {} }));
});
