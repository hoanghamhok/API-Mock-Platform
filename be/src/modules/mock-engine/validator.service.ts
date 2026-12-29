import { Injectable } from '@nestjs/common';
import Ajv, { ErrorObject, ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import { JsonObject } from '../../common/openapi/json';

const MAX_COMPILED_SCHEMAS = 500;

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

@Injectable()
export class ValidatorService {
  private ajv = createAjv();
  private readonly compiled = new Map<string, ValidateFunction>();

  validate(body: unknown, schema: JsonObject | null | undefined): ValidationResult {
    if (!schema || Object.keys(schema).length === 0) {
      return { valid: true, errors: [] };
    }

    try {
      const validate = this.compile(schema);
      const valid = validate(body);

      return {
        valid,
        errors: valid ? [] : this.formatErrors(validate.errors ?? []),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid JSON Schema';
      return { valid: false, errors: [message] };
    }
  }

  /** Throws when the schema itself is wrong, so a bad spec can be refused before it is saved. */
  compile(schema: JsonObject): ValidateFunction {
    // Schemas are read from the database, so the object is new on every request.
    // Comparing by content is what makes the cache work.
    const key = JSON.stringify(schema);
    const cached = this.compiled.get(key);
    if (cached) {
      return cached;
    }

    if (this.compiled.size >= MAX_COMPILED_SCHEMAS) {
      // Ajv remembers every schema it compiled, so both have to go.
      this.compiled.clear();
      this.ajv = createAjv();
    }
    const validate = this.ajv.compile(schema);
    this.compiled.set(key, validate);
    return validate;
  }

  private formatErrors(errors: ErrorObject[]) {
    return errors.map((error) => {
      const path = error.instancePath || '/';
      return `${path} ${error.message ?? 'is invalid'}`.trim();
    });
  }
}

function createAjv() {
  const ajv = new Ajv({ allErrors: true, strict: false, logger: false });
  addFormats(ajv);
  return ajv;
}
