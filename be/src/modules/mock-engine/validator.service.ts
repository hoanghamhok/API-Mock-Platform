import { Injectable } from '@nestjs/common';
import Ajv, { ErrorObject, ValidateFunction } from 'ajv';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

@Injectable()
export class ValidatorService {
  private readonly ajv = new Ajv({
    allErrors: true,
    strict: false,
    coerceTypes: false,
  });

  private readonly compiledSchemas = new WeakMap<object, ValidateFunction>();

  validate(body: unknown, schema: Record<string, unknown> | null | undefined): ValidationResult {
    if (!schema || Object.keys(schema).length === 0) {
      return { valid: true, errors: [] };
    }

    try {
      const validate = this.getValidator(schema);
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

  private getValidator(schema: Record<string, unknown>) {
    const cached = this.compiledSchemas.get(schema);
    if (cached) {
      return cached;
    }

    const compiled = this.ajv.compile(schema);
    this.compiledSchemas.set(schema, compiled);
    return compiled;
  }

  private formatErrors(errors: ErrorObject[]) {
    return errors.map((error) => {
      const path = error.instancePath || '/';
      return `${path} ${error.message ?? 'is invalid'}`.trim();
    });
  }
}
