import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  LoggerService,
  Optional,
} from '@nestjs/common';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import { Response } from 'express';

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
    const request = ctx.getRequest<{ method?: string; url?: string; id?: string }>();
    const statusCode =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : undefined;

    const message =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'message' in exceptionResponse
        ? (exceptionResponse as { message: string | string[] }).message
        : exception instanceof Error
          ? exception.message
          : 'Internal server error';
    const code =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'code' in exceptionResponse
        ? String((exceptionResponse as { code: string }).code)
        : this.statusToCode(statusCode);
    const details =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'error' in exceptionResponse
        ? (exceptionResponse as { error: unknown }).error
        : undefined;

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
      code,
      message,
      details,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }

  private statusToCode(statusCode: number) {
    if (statusCode === HttpStatus.NOT_FOUND) {
      return 'NOT_FOUND';
    }
    if (statusCode === HttpStatus.FORBIDDEN) {
      return 'FORBIDDEN';
    }
    if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
      return 'RATE_LIMITED';
    }
    if (statusCode >= 500) {
      return 'INTERNAL_SERVER_ERROR';
    }
    return 'BAD_REQUEST';
  }
}
