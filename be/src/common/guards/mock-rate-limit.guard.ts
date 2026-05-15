import { Injectable } from '@nestjs/common';
import { Request } from 'express';
import { FixedWindowRateLimitGuard } from './fixed-window-rate-limit.guard';

@Injectable()
export class MockRateLimitGuard extends FixedWindowRateLimitGuard {
  protected readonly limit = Number(process.env.RATE_LIMIT_MOCK_LIMIT ?? 1000);

  protected getKey(request: Request) {
    return `mock:${request.params.projectId ?? 'unknown'}`;
  }
}
