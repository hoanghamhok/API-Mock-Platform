import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class SanitizationPipe implements PipeTransform {
  transform(value: unknown, _metadata: ArgumentMetadata) {
    return this.sanitize(value);
  }

  private sanitize(value: unknown): unknown {
    if (typeof value === 'string') {
      return value.trim().replace(/\u0000/g, '');
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.sanitize(item));
    }

    if (typeof value === 'object' && value !== null) {
      return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>(
        (sanitized, [key, item]) => {
          if (['__proto__', 'constructor', 'prototype'].includes(key)) {
            return sanitized;
          }
          sanitized[key] = this.sanitize(item);
          return sanitized;
        },
        {},
      );
    }

    return value;
  }
}
