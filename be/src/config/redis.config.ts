import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export function redisOptions(config: ConfigService) {
  return {
    host: config.get<string>('REDIS_HOST', 'localhost'),
    port: config.get<number>('REDIS_PORT', 6379),
    db: config.get<number>('REDIS_DB', 0),
  };
}

/** For features that keep working without Redis: a command fails at once instead of waiting. */
export function createOptionalRedis(config: ConfigService) {
  const redis = new Redis({
    ...redisOptions(config),
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  // ioredis reconnects by itself, and without a listener it prints every failed attempt.
  redis.on('error', () => undefined);
  return redis;
}
