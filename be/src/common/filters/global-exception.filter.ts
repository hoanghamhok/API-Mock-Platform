import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  LoggerService,
  Optional,
} from '@nestjs/common';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { asRecord } from '../openapi/json';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    @Optional()
    @Inject(WINSTON_MODULE_NEST_PROVIDER)
    private readonly logger?: LoggerService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<{ method?: string; url?: string }>();
    const error = this.toHttpException(exception);
    const statusCode = error?.getStatus() ?? HttpStatus.INTERNAL_SERVER_ERROR;
    const body = asRecord(error?.getResponse());

    // The text of an unexpected error may contain SQL or file paths: it goes to the log only.
    const message = body?.message ?? error?.message ?? 'Internal server error';

    if (statusCode >= 500) {
      this.logger?.error(
        exception instanceof Error ? exception.message : 'Unhandled exception',
        exception instanceof Error ? exception.stack : undefined,
        'GlobalExceptionFilter',
      );
    } else {
      this.logger?.warn?.(
        `${request.method ?? 'HTTP'} ${request.url ?? ''} failed with ${statusCode}: ${JSON.stringify(message)}`,
        'GlobalExceptionFilter',
      );
    }

    response.status(statusCode).json({
      statusCode,
      code: body?.code ?? this.statusToCode(statusCode),
      message,
      details: body?.error,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  /** Returns null when the error is not meant for the client. */
  private toHttpException(exception: unknown): HttpException | null {
    if (exception instanceof HttpException) {
      return exception;
    }
    // 23505 = unique_violation: two requests created the same thing at the same moment.
    if (exception instanceof QueryFailedError && exception.driverError?.code === '23505') {
      return new ConflictException('This item already exists');
    }
    // Express middleware marks its own client errors, for example a body that is too large.
    const { status, expose, message } = (exception ?? {}) as Record<string, unknown>;
    return expose === true && typeof status === 'number'
      ? new HttpException(String(message), status)
      : null;
  }

  private statusToCode(statusCode: number) {
    return statusCode === HttpStatus.TOO_MANY_REQUESTS
      ? 'RATE_LIMITED'
      : (HttpStatus[statusCode] ?? 'ERROR');
  }
}
