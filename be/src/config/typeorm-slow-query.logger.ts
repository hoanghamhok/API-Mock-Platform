import { Logger as TypeOrmLogger, QueryRunner } from 'typeorm';
import winston from 'winston';

/** Query parameters are never logged: they include password hashes and email addresses. */
export class TypeOrmSlowQueryLogger implements TypeOrmLogger {
  constructor(
    private readonly thresholdMs: number,
    private readonly logger = winston.createLogger({
      transports: [
        new winston.transports.Console(),
        new winston.transports.File({
          filename: 'logs/slow-query.log',
          maxsize: 5 * 1024 * 1024,
          maxFiles: 3,
        }),
      ],
      format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    }),
  ) {}

  logQuery() {}

  logQueryError(error: string | Error, query: string) {
    this.logger.error('Database query failed', {
      reason: error instanceof Error ? error.message : error,
      query,
    });
  }

  logQuerySlow(time: number, query: string) {
    if (time >= this.thresholdMs) {
      this.logger.warn('Slow database query', { durationMs: time, query });
    }
  }

  logSchemaBuild() {}

  logMigration(message: string) {
    this.logger.info(message);
  }

  log(level: 'log' | 'info' | 'warn', message: unknown, _queryRunner?: QueryRunner) {
    this.logger[level === 'log' ? 'info' : level](String(message));
  }
}
