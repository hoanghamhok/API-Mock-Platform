import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { QueryFailedError, Repository } from 'typeorm';
import { createOptionalRedis } from '../../config/redis.config';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';
import { EventsGateway } from './events.gateway';

const BUFFER_KEY = 'mock-engine:request-log-buffer';
const FLUSH_INTERVAL_MS = 5_000;
const BATCH_SIZE = 500;
const MAX_LOGS_IN_MEMORY = 10_000;
const SECRET_HEADERS = ['authorization', 'cookie', 'proxy-authorization', 'x-api-key'];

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
> & { createdAt: string };

/**
 * Mock calls must stay fast, so their logs wait in a Redis list and are written to Postgres in
 * batches. Members watching the project see each one immediately over WebSocket.
 */
@Injectable()
export class RequestLogService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RequestLogService.name);
  private readonly memoryBuffer: RequestLogPayload[] = [];
  private readonly redis: Redis;
  private flushTimer: NodeJS.Timeout | null = null;
  private writing = Promise.resolve();

  constructor(
    @InjectRepository(MockRequestLog)
    private readonly requestLogs: Repository<MockRequestLog>,
    private readonly eventsGateway: EventsGateway,
    config: ConfigService,
  ) {
    this.redis = createOptionalRedis(config);
  }

  async onModuleInit() {
    // ioredis keeps retrying in the background if this first attempt fails.
    await this.redis.connect().catch(() => undefined);

    this.flushTimer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
  }

  async onModuleDestroy() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }

    await this.flush();
    this.redis.disconnect();
  }

  async saveLog(data: RequestLogPayload) {
    const log = this.prepare(data);
    this.eventsGateway.pushLog(log.projectId, log);
    await this.enqueue([log]);
  }

  /** Stores everything that is waiting, so a query that follows sees every call made so far. */
  flush() {
    // One after the other: whoever asks during a write also waits for that one.
    this.writing = this.writing.then(() => this.writeWaitingLogs());
    return this.writing;
  }

  private async writeWaitingLogs() {
    try {
      for (let batch = await this.takeBatch(); batch.length; batch = await this.takeBatch()) {
        await this.store(batch);
      }
    } catch (error) {
      // Nobody awaits the timer. An error that escapes here would stop the whole server.
      this.logger.error(`Request logs were not saved, will retry: ${messageOf(error)}`);
    }
  }

  private async enqueue(logs: RequestLogPayload[]) {
    try {
      await this.redis.rpush(BUFFER_KEY, ...logs.map((log) => JSON.stringify(log)));
    } catch {
      this.memoryBuffer.push(...logs);
      this.memoryBuffer.splice(0, this.memoryBuffer.length - MAX_LOGS_IN_MEMORY);
    }
  }

  private async takeBatch(): Promise<RequestLogPayload[]> {
    const fromMemory = this.memoryBuffer.splice(0, BATCH_SIZE);
    if (fromMemory.length) {
      return fromMemory;
    }

    try {
      // LPOP reads and removes in one step, so two servers never store the same log twice.
      const items = await this.redis.lpop(BUFFER_KEY, BATCH_SIZE);
      return (items ?? []).map((item) => JSON.parse(item) as RequestLogPayload);
    } catch {
      return [];
    }
  }

  private async store(logs: RequestLogPayload[]) {
    try {
      await this.requestLogs.insert(logs as never);
    } catch (error) {
      if (!isBadData(error)) {
        await this.enqueue(logs);
        throw error;
      }
      await this.storeOneByOne(logs);
    }
  }

  /** One row Postgres refuses must not cost us the other 499. */
  private async storeOneByOne(logs: RequestLogPayload[]) {
    for (const log of logs) {
      try {
        await this.requestLogs.insert(log as never);
      } catch {
        // The route may have left the spec since the call. Keep the log without it.
        await this.requestLogs
          .insert({ ...log, routeId: null } as never)
          .catch((error) => this.logger.warn(`Dropped a request log: ${messageOf(error)}`));
      }
    }
  }

  /** Hides credentials and fits the values into their columns. */
  private prepare(data: RequestLogPayload): RequestLogPayload {
    return {
      ...data,
      // Postgres text cannot hold a NUL character.
      path: data.path.replaceAll('\u0000', '').slice(0, 900),
      userAgent: data.userAgent?.slice(0, 255) ?? null,
      requestHeaders: Object.fromEntries(
        Object.entries(data.requestHeaders).map(([name, value]) => [
          name,
          SECRET_HEADERS.includes(name.toLowerCase()) ? '[hidden]' : value,
        ]),
      ),
    };
  }
}

/** SQLSTATE class 22 is a value that does not fit, 23 a broken constraint. Neither improves on retry. */
function isBadData(error: unknown) {
  const code = error instanceof QueryFailedError ? error.driverError?.code : undefined;
  return /^2[23]/.test(String(code));
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
