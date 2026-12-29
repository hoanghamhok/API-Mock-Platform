import { ArgumentMetadata, Injectable, PipeTransform } from '@nestjs/common';

/**
 * Removes what would break further down: NUL characters, which Postgres refuses, and
 * `__proto__` keys. It does not trim, because spaces in a password or in an API example matter.
 */
@Injectable()
export class SanitizationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    // "custom" covers uploaded files and @CurrentUser(). Copying a file would destroy its buffer.
    return metadata.type === 'custom' ? value : this.sanitize(value);
  }

  private sanitize(value: unknown): unknown {
    if (typeof value === 'string') {
      return value.replaceAll('\u0000', '');
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.sanitize(item));
    }

    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => key !== '__proto__')
          .map(([key, item]) => [key.replaceAll('\u0000', ''), this.sanitize(item)]),
      );
    }

    return value;
  }
}
