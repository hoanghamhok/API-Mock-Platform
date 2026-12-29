import { ArgumentsHost, Catch, ExceptionFilter, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';

/** The browser itself is on this address, so a failure must lead back to a page, not to JSON. */
@Catch()
@Injectable()
export class GoogleCallbackFilter implements ExceptionFilter {
  private readonly logger = new Logger(GoogleCallbackFilter.name);

  constructor(private readonly config: ConfigService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    this.logger.warn(
      `Google sign-in failed: ${exception instanceof Error ? exception.message : exception}`,
    );
    host
      .switchToHttp()
      .getResponse<Response>()
      .redirect(`${this.config.getOrThrow<string>('FRONTEND_URL')}/auth/login?error=google`);
  }
}
