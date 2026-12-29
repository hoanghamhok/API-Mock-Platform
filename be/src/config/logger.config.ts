import { utilities as nestWinstonModuleUtilities } from 'nest-winston';
import winston from 'winston';

// Keeps a long-running server from filling the disk.
const rotation = { maxsize: 5 * 1024 * 1024, maxFiles: 3 };

export const createWinstonLoggerOptions = () => ({
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.ms(),
        nestWinstonModuleUtilities.format.nestLike('ApiMockPlatform', {
          colors: true,
          prettyPrint: true,
        }),
      ),
    }),
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      ...rotation,
      format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
      ...rotation,
      format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
    }),
  ],
});
