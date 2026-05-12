import test from 'node:test';
import assert from 'node:assert/strict';
import { ValidatorService } from './validator.service';

test('validate returns valid for a body matching the JSON Schema', () => {
  const validator = new ValidatorService();

  const result = validator.validate(
    { name: 'Ada', age: 32 },
    {
      type: 'object',
      required: ['name', 'age'],
      properties: {
        name: { type: 'string' },
        age: { type: 'integer', minimum: 18 },
      },
      additionalProperties: false,
    },
  );

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('validate returns formatted errors for invalid body', () => {
  const validator = new ValidatorService();

  const result = validator.validate(
    { name: 'Ada', age: 12, role: 'admin' },
    {
      type: 'object',
      required: ['name', 'age'],
      properties: {
        name: { type: 'string' },
        age: { type: 'integer', minimum: 18 },
      },
      additionalProperties: false,
    },
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('must NOT have additional properties')));
  assert.ok(result.errors.some((error) => error.includes('must be >= 18')));
});

test('validate treats empty schema as valid', () => {
  const validator = new ValidatorService();

  const result = validator.validate({ anything: true }, null);

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});
