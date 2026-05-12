import { Injectable } from '@nestjs/common';
import { JSONSchema } from './ai.types';
import { OpenAIService } from './openai.service';

@Injectable()
export class MockDataGeneratorService {
  constructor(private readonly openai: OpenAIService) {}

  async generateFromSchema(schema: JSONSchema): Promise<unknown> {
    const resolved = this.resolveSchema(schema, schema);

    if (this.isSimpleSchema(resolved)) {
      return this.generateValue(resolved, schema);
    }

    try {
      return await this.openai.completeJson<unknown>([
        'Generate one realistic JSON sample that validates against this JSON Schema.',
        'Use real-looking names, emails, addresses, ids, and dates. Return only the sample JSON.',
        JSON.stringify(schema),
      ].join('\n'));
    } catch {
      return this.generateValue(resolved, schema);
    }
  }

  private generateValue(schema: JSONSchema, root: JSONSchema): unknown {
    const resolved = this.resolveSchema(schema, root);

    if (resolved.example !== undefined) {
      return resolved.example;
    }

    if (resolved.default !== undefined) {
      return resolved.default;
    }

    if (resolved.enum?.length) {
      return resolved.enum[0];
    }

    if (resolved.oneOf?.length || resolved.anyOf?.length) {
      return this.generateValue((resolved.oneOf ?? resolved.anyOf ?? [])[0], root);
    }

    if (resolved.allOf?.length) {
      return Object.assign(
        {},
        ...resolved.allOf.map((item) => this.generateValue(item, root)),
      );
    }

    const type = this.getType(resolved);
    switch (type) {
      case 'string':
        return this.fakeString(resolved);
      case 'number':
        return 42.5;
      case 'integer':
        return 42;
      case 'boolean':
        return true;
      case 'array':
        return [
          this.generateValue(
            Array.isArray(resolved.items) ? resolved.items[0] : resolved.items ?? { type: 'string' },
            root,
          ),
        ];
      case 'object':
      default:
        return Object.entries(resolved.properties ?? {}).reduce<Record<string, unknown>>(
          (sample, [key, propertySchema]) => {
            sample[key] = this.generateValue(propertySchema, root);
            return sample;
          },
          {},
        );
    }
  }

  private resolveSchema(schema: JSONSchema, root: JSONSchema): JSONSchema {
    if (!schema.$ref) {
      return schema;
    }

    const refPath = schema.$ref.replace(/^#\//, '').split('/');
    const resolved = refPath.reduce<unknown>((current, part) => {
      if (typeof current !== 'object' || current === null) {
        return undefined;
      }
      return (current as Record<string, unknown>)[part];
    }, root);

    return typeof resolved === 'object' && resolved !== null
      ? (resolved as JSONSchema)
      : schema;
  }

  private isSimpleSchema(schema: JSONSchema): boolean {
    if (schema.oneOf?.length || schema.anyOf?.length || schema.allOf?.length) {
      return false;
    }

    const type = this.getType(schema);
    if (['string', 'number', 'integer', 'boolean'].includes(type)) {
      return true;
    }

    if (type === 'array') {
      const itemSchema = Array.isArray(schema.items) ? schema.items[0] : schema.items;
      return !itemSchema || this.isSimpleSchema(itemSchema);
    }

    return (
      type === 'object' &&
      Object.keys(schema.properties ?? {}).length <= 8 &&
      Object.values(schema.properties ?? {}).every((property) => this.isSimpleSchema(property))
    );
  }

  private getType(schema: JSONSchema) {
    if (Array.isArray(schema.type)) {
      return schema.type.find((type) => type !== 'null') ?? 'object';
    }

    if (schema.type) {
      return schema.type;
    }

    if (schema.properties) {
      return 'object';
    }

    if (schema.items) {
      return 'array';
    }

    return 'string';
  }

  private fakeString(schema: JSONSchema) {
    switch (schema.format) {
      case 'email':
        return 'linh.nguyen@example.com';
      case 'date':
        return '2026-05-12';
      case 'date-time':
        return '2026-05-12T09:30:00.000Z';
      case 'uuid':
        return '7f1b0f7c-1f4d-4e8d-9f3a-1d1a6c7d8e9f';
      case 'uri':
      case 'url':
        return 'https://example.com/profile/linh-nguyen';
      default:
        return 'Linh Nguyen';
    }
  }
}
