import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class AiService {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(config: ConfigService) {
    this.client = new OpenAI({
      apiKey: config.get<string>('OPENAI_API_KEY', ''),
    });
    this.model = config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
  }

  async generateJson(prompt: string): Promise<unknown> {
    const completion = await this.client.chat.completions.create({
      model: this.model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You generate concise JSON for API contract testing. Return valid JSON only.',
        },
        { role: 'user', content: prompt },
      ],
    });

    const content = completion.choices[0]?.message.content ?? '{}';
    return JSON.parse(content);
  }
}
