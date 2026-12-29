import assert from 'node:assert/strict';
import test from 'node:test';
import { diffSpecs } from './spec-diff';

const json = (schema: object) => ({ content: { 'application/json': { schema } } });
const petSpec = (pet: object, operation: object = {}) => ({
  paths: {
    '/pets/{id}': {
      put: {
        requestBody: json({ $ref: '#/components/schemas/Pet' }),
        responses: { 200: json({ $ref: '#/components/schemas/Pet' }) },
        ...operation,
      },
    },
  },
  components: { schemas: { Pet: { type: 'object', ...pet } } },
});
const summary = (oldSpec: object, newSpec: object) =>
  diffSpecs(oldSpec as never, newSpec as never).map(
    ({ type, location }) => `${type}: ${location.replace('PUT /pets/{id} ', '')}`,
  );
const name = { name: { type: 'string' } };
const age = { age: { type: 'integer' } };

test('identical specs have no changes', () => {
  assert.deepEqual(summary(petSpec({ properties: name }), petSpec({ properties: name })), []);
});

test('a new required field breaks requests and is only an addition in responses', () => {
  assert.deepEqual(
    summary(
      petSpec({ properties: name }),
      petSpec({ properties: { ...name, ...age }, required: ['age'] }),
    ),
    ['breaking: request.age', 'addition: response 200.age'],
  );
});

test('a removed field breaks responses, not requests', () => {
  assert.deepEqual(
    summary(petSpec({ properties: { ...name, ...age } }), petSpec({ properties: name })),
    ['non-breaking: request.age', 'breaking: response 200.age'],
  );
});

test('a wider type breaks responses, a narrower one breaks requests', () => {
  const integer = petSpec({ properties: { price: { type: 'integer' } } });
  const number = petSpec({ properties: { price: { type: 'number' } } });

  assert.deepEqual(summary(integer, number), ['breaking: response 200.price']);
  assert.deepEqual(summary(number, integer), ['breaking: request.price']);
});

test('null is a type too', () => {
  const before = petSpec({ properties: name });
  const after = petSpec({ properties: { name: { type: 'string', nullable: true } } });

  assert.deepEqual(summary(before, after), ['breaking: response 200.name']);
  assert.deepEqual(summary(after, before), ['breaking: request.name']);
});

test('removing an enum value breaks requests, adding one breaks responses', () => {
  const two = petSpec({ properties: { status: { type: 'string', enum: ['a', 'b'] } } });
  const one = petSpec({ properties: { status: { type: 'string', enum: ['a'] } } });

  assert.deepEqual(summary(two, one), ['breaking: request.status']);
  assert.deepEqual(summary(one, two), ['breaking: response 200.status']);
});

test('fields inherited through allOf count', () => {
  const inherited = {
    ...petSpec({ allOf: [{ $ref: '#/components/schemas/Named' }] }),
  };
  Object.assign(inherited.components.schemas, { Named: { type: 'object', properties: name } });

  assert.deepEqual(summary(petSpec({ properties: name }), inherited), []);
});

test('fields only the server writes do not matter in requests', () => {
  const id = { id: { type: 'integer', readOnly: true } };
  assert.deepEqual(
    summary(
      petSpec({ properties: name }),
      petSpec({ properties: { ...name, ...id }, required: ['id'] }),
    ),
    ['addition: response 200.id'],
  );
});

test('parameters, responses and required bodies', () => {
  const query = (parameter: object) => ({
    parameters: [{ in: 'query', name: 'sort', schema: { type: 'string' }, ...parameter }],
  });
  const before = petSpec({}, query({}));

  assert.deepEqual(summary(before, petSpec({}, query({ required: true }))), [
    'breaking: query sort',
  ]);
  assert.deepEqual(summary(before, petSpec({})), ['non-breaking: query sort']);
  assert.deepEqual(summary(petSpec({}), before), ['addition: query sort']);
  assert.deepEqual(summary(petSpec({}), petSpec({}, { responses: { 204: {} } })), [
    'breaking: response 200',
    'addition: response 204',
  ]);
});

test('renaming a path parameter is not a change, removing an endpoint is', () => {
  const before = petSpec({ properties: name });
  const renamed = { ...before, paths: { '/pets/{petId}': before.paths['/pets/{id}'] } };

  assert.deepEqual(summary(before, renamed), []);
  assert.deepEqual(summary(before, { paths: {} }), ['breaking: PUT /pets/{id}']);
});

test('schemas that contain themselves are compared once', () => {
  const tree = (value: object) =>
    petSpec({
      properties: {
        value,
        children: { type: 'array', items: { $ref: '#/components/schemas/Pet' } },
      },
    });

  assert.deepEqual(summary(tree({ type: 'string' }), tree({ type: 'integer' })), [
    'breaking: request.value',
    'breaking: response 200.value',
  ]);
});
