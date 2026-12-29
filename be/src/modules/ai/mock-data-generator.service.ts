import { Injectable, Logger } from '@nestjs/common';
import { JsonObject } from '../../common/openapi/json';
import { sampleFromSchema } from '../../common/openapi/sample';
import { OpenAIService } from './openai.service';

@Injectable()
export class MockDataGeneratorService {
  private readonly logger = new Logger(MockDataGeneratorService.name);

  constructor(private readonly openai: OpenAIService) {}

  async generateFromSchema(schema: JsonObject): Promise<unknown> {
    if (this.openai.isConfigured()) {
      try {
        return await this.openai.completeJson<unknown>(
          [
            'Generate one realistic JSON sample that validates against this JSON Schema.',
            'Use real-looking names, emails, addresses, ids, and dates. Return only the sample JSON.',
            JSON.stringify(schema),
          ].join('\n'),
        );
      } catch (error) {
        this.logger.warn(`AI sample skipped: ${error instanceof Error ? error.message : error}`);
      }
    }
    return sampleFromSchema(schema, schema);
  }
}
