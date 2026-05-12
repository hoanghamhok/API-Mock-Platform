import {
  Injectable,
  InternalServerErrorException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import OpenAI from 'openai';
import { createHash } from 'crypto';

@Injectable()
export class OpenAIService implements OnModuleInit, OnModuleDestroy {
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly redis: Redis;
  private redisAvailable = false;

  constructor(private readonly config: ConfigService) {
    this.client = new OpenAI({
      apiKey: config.get<string>('OPENAI_API_KEY', ''),
    });
    this.model = config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.redis = new Redis({
      host: config.get<string>('REDIS_HOST', 'localhost'),
      port: config.get<number>('REDIS_PORT', 6379),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    this.redis.on('error', () => {
      this.redisAvailable = false;
    });
  }

  async onModuleInit() {
    try {
      await this.redis.connect();
      this.redisAvailable = true;
    } catch {
      this.redisAvailable = false;
    }
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }

  getModel() {
    return this.model;
  }

  async complete(prompt: string): Promise<string> {
    this.assertConfigured();

    const cacheKey = this.getCacheKey(prompt);
    const cached = await this.getCached(cacheKey);
    if (cached !== null) {
      return cached;
    }

    const content = await this.withRateLimitRetry(async () => {
      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'system',
            content:
              'You are an API testing assistant. Return concise, implementation-ready output.',
          },
          { role: 'user', content: prompt },
        ],
      });

      return completion.choices[0]?.message.content?.trim() ?? '';
    });

    await this.setCached(cacheKey, content);
    return content;
  }

  async *completeStream(prompt: string): AsyncGenerator<string> {
    this.assertConfigured();

    const stream = await this.withRateLimitRetry(() =>
      this.client.chat.completions.create({
        model: this.model,
        stream: true,
        messages: [
          {
            role: 'system',
            content:
              'You are an API testing assistant. Stream concise, implementation-ready output.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    );

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  }

  async completeJson<T>(prompt: string): Promise<T> {
    const response = await this.complete(`${prompt}\n\nReturn valid JSON only.`);
    try {
      return JSON.parse(this.extractJson(response)) as T;
    } catch (error) {
      throw new InternalServerErrorException({
        message: 'OpenAI returned invalid JSON',
        cause: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private assertConfigured() {
    if (!this.config.get<string>('OPENAI_API_KEY')) {
      throw new ServiceUnavailableException('OPENAI_API_KEY is not configured');
    }
  }

  private async withRateLimitRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        if (!this.isRateLimitError(error) || attempt === 2) {
          break;
        }

        await this.delay(500 * 2 ** attempt);
      }
    }

    if (this.isRateLimitError(lastError)) {
      throw new ServiceUnavailableException('OpenAI rate limit exceeded after retries');
    }

    throw new ServiceUnavailableException({
      message: 'OpenAI request failed',
      cause: lastError instanceof Error ? lastError.message : String(lastError),
    });
  }

  private isRateLimitError(error: unknown) {
    return (
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      (error as { status?: number }).status === 429
    );
  }

  private getCacheKey(prompt: string) {
    const hash = createHash('sha256').update(`${this.model}:${prompt}`).digest('hex');
    return `ai:complete:${hash}`;
  }

  private async getCached(key: string) {
    if (!this.redisAvailable) {
      return null;
    }

    try {
      return await this.redis.get(key);
    } catch {
      this.redisAvailable = false;
      return null;
    }
  }

  private async setCached(key: string, value: string) {
    if (!this.redisAvailable || !value) {
      return;
    }

    try {
      await this.redis.set(key, value, 'EX', 60 * 60);
    } catch {
      this.redisAvailable = false;
    }
  }

  private extractJson(value: string) {
    const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return fenced[1].trim();
    }

    return value.trim();
  }

  private delay(ms: number) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}

export { OpenAIService as AiService };
