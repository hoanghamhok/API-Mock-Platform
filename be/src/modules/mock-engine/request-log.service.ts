import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { Repository } from 'typeorm';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { EventsGateway } from './events.gateway';

export type RequestLogPayload = Pick<
  MockRequestLog,
  | 'projectId'
  | 'routeId'
  | 'method'
  | 'path'
  | 'query'
  | 'requestHeaders'
  | 'requestBody'
  | 'responseStatusCode'
  | 'responseBody'
  | 'durationMs'
  | 'ipAddress'
  | 'userAgent'
>;

@Injectable()
export class RequestLogService implements OnModuleInit, OnModuleDestroy {
  private readonly bufferKey = 'mock-engine:request-log-buffer';
  private readonly memoryBuffer: RequestLogPayload[] = [];
  private readonly redis: Redis;
  private flushTimer: NodeJS.Timeout | null = null;
  private redisAvailable = false;

  constructor(
    @InjectRepository(MockRequestLog)
    private readonly requestLogs: Repository<MockRequestLog>,
    private readonly eventsGateway: EventsGateway,
    config: ConfigService,
  ) {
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

    this.flushTimer = setInterval(() => {
      void this.flush();
    }, 5000);
  }

  async onModuleDestroy() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }

    await this.flush();
    this.redis.disconnect();
  }

  async saveLog(data: RequestLogPayload) {
    this.eventsGateway.pushLog(data.projectId, {
      ...data,
      createdAt: new Date().toISOString(),
    });

    if (this.redisAvailable) {
      try {
        await this.redis.rpush(this.bufferKey, JSON.stringify(data));
        return;
      } catch {
        this.redisAvailable = false;
      }
    }

    this.memoryBuffer.push(data);
  }

  async flush() {
    const logs = await this.drainLogs();
    if (logs.length === 0) {
      return;
    }

    await this.requestLogs.insert(logs as never);
  }

  private async drainLogs() {
    const logs = [...this.memoryBuffer.splice(0)];

    if (!this.redisAvailable) {
      return logs;
    }

    try {
      const serializedLogs = await this.redis.lrange(this.bufferKey, 0, -1);
      if (serializedLogs.length > 0) {
        await this.redis.del(this.bufferKey);
      }

      return logs.concat(
        serializedLogs.flatMap((serializedLog) => {
          try {
            return [JSON.parse(serializedLog) as RequestLogPayload];
          } catch {
            return [];
          }
        }),
      );
    } catch {
      this.redisAvailable = false;
      return logs;
    }
  }
}
