import {
  BadGatewayException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import OpenAI from 'openai';
import { sha256 } from '../../common/hash';
import { createOptionalRedis } from '../../config/redis.config';

const CACHE_SECONDS = 60 * 60;

@Injectable()
export class OpenAIService implements OnModuleInit, OnModuleDestroy {
  private readonly apiKey: string;
  private readonly client: OpenAI;
  private readonly model: string;
  private readonly redis: Redis;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('OPENAI_API_KEY', '');
    this.model = config.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.client = new OpenAI({
      apiKey: this.apiKey,
      // The library waits and tries again by itself after a rate limit or a network error.
      maxRetries: 2,
      timeout: 60_000,
    });
    this.redis = createOptionalRedis(config);
  }

  async onModuleInit() {
    await this.redis.connect().catch(() => undefined);
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }

  isConfigured() {
    return Boolean(this.apiKey);
  }

  getModel() {
    return this.model;
  }

  async completeJson<T>(prompt: string): Promise<T> {
    const response = await this.complete(`${prompt}\n\nReturn valid JSON only.`);
    try {
      return JSON.parse(this.extractJson(response)) as T;
    } catch {
      throw new BadGatewayException('OpenAI returned invalid JSON');
    }
  }

  /** The same prompt within an hour is answered from Redis and costs nothing. */
  private async complete(prompt: string): Promise<string> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('OPENAI_API_KEY is not configured');
    }

    const cacheKey = `ai:complete:${sha256(`${this.model}:${prompt}`)}`;
    const cached = await this.redis.get(cacheKey).catch(() => null);
    if (cached) {
      return cached;
    }

    const completion = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'system',
          content: 'You are an API testing assistant. Return concise, implementation-ready output.',
        },
        { role: 'user', content: prompt },
      ],
    });
    const content = completion.choices[0]?.message.content?.trim() ?? '';
    if (content) {
      await this.redis.set(cacheKey, content, 'EX', CACHE_SECONDS).catch(() => undefined);
    }
    return content;
  }

  private extractJson(value: string) {
    const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
    return (fenced?.[1] ?? value).trim();
  }
}
