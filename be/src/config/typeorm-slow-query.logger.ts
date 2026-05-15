import { Logger as TypeOrmLogger, QueryRunner } from 'typeorm';
import winston from 'winston';

export class TypeOrmSlowQueryLogger implements TypeOrmLogger {
  constructor(
    private readonly thresholdMs: number,
    private readonly logger = winston.createLogger({
      transports: [
        new winston.transports.Console(),
        new winston.transports.File({ filename: 'logs/slow-query.log' }),
      ],
      format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    }),
  ) {}

  logQuery() {}

  logQueryError(error: string | Error, query: string, parameters?: unknown[]) {
    this.logger.error('Database query failed', { error, query, parameters });
  }

  logQuerySlow(time: number, query: string, parameters?: unknown[]) {
    if (time >= this.thresholdMs) {
      this.logger.warn('Slow database query', { durationMs: time, query, parameters });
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
