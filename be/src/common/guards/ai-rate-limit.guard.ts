import { Injectable } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser } from '../interfaces/authenticated-request.interface';
import { FixedWindowRateLimitGuard } from './fixed-window-rate-limit.guard';

@Injectable()
export class AiRateLimitGuard extends FixedWindowRateLimitGuard {
  protected readonly limit = Number(process.env.RATE_LIMIT_AI_LIMIT ?? 10);

  protected getKey(request: Request & { user?: AuthenticatedUser }) {
    return `ai:${request.user?.sub ?? request.ip ?? 'anonymous'}`;
  }
}
