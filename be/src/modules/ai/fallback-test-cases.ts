import { asRecord, JsonObject } from '../../common/openapi/json';
import { resolveRef } from '../../common/openapi/refs';
import { sampleFromSchema } from '../../common/openapi/sample';
import { MockRoute } from '../../database/entities/mock-route.entity';
import { TestCase, TestCaseKind } from './ai.types';

/**
 * Test cases derived from the spec alone, for when no language model is available. Each one says
 * what the mock server really answers, so all of them pass against a mock of the same spec.
 */
export function fallbackTestCases(route: MockRoute): TestCase[] {
  const schema = route.requestSchema;
  const body = schema && sampleFromSchema(schema, schema, 'request');
  const valid = body === null ? {} : { body };
  const success = { statusCode: route.statusCode, body: route.responseBody };

  const cases = [
    testCase('happy_path', `Returns ${route.statusCode} for a valid request`, valid, success),
  ];

  const fields = asRecord(body);
  const names = schema && resolveRef(schema, schema)?.required;
  const required = Array.isArray(names) ? names.map(String) : [];
  if (fields) {
    const requiredOnly = Object.fromEntries(
      Object.entries(fields).filter(([name]) => required.includes(name)),
    );
    if (required.length && Object.keys(requiredOnly).length < Object.keys(fields).length) {
      cases.push(
        testCase(
          'edge_case',
          'Accepts a body with only the required fields',
          { body: requiredOnly },
          success,
        ),
      );
    }

    for (const name of required) {
      const { [name]: _missing, ...incomplete } = fields;
      cases.push(
        testCase('error_case', `Rejects a body without "${name}"`, { body: incomplete }, REJECTED),
      );
    }
    for (const [name, value] of Object.entries(fields)) {
      if (typeof value === 'number' || typeof value === 'boolean') {
        cases.push(
          testCase(
            'error_case',
            `Rejects text in "${name}"`,
            { body: { ...fields, [name]: 'not a ' + typeof value } },
            REJECTED,
          ),
        );
      }
    }
  }

  // Errors the spec documents can be requested from the mock server by name.
  for (const { name, statusCode, responseBody } of route.scenarios ?? []) {
    if (statusCode >= 400) {
      cases.push(
        testCase(
          'error_case',
          `Handles the ${name} response`,
          { headers: { 'X-Mock-Scenario': name }, ...valid },
          { statusCode, body: responseBody },
        ),
      );
    }
  }

  return cases.slice(0, 12);
}

const REJECTED = { statusCode: 400, body: { message: 'Request body validation failed' } };

function testCase(
  kind: TestCaseKind,
  title: string,
  request: JsonObject,
  expectedResponse: JsonObject,
): TestCase {
  return {
    kind,
    title: title.slice(0, 220),
    description: `${title}.`,
    request,
    expectedResponse,
  };
}
