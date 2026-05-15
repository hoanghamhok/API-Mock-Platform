import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

@Injectable()
export abstract class FixedWindowRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();

  protected abstract readonly limit: number;
  protected readonly ttlMs = 60_000;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const key = this.getKey(request);
    const now = Date.now();
    const bucket = this.buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.ttlMs });
      return true;
    }

    bucket.count += 1;
    if (bucket.count > this.limit) {
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: `Rate limit exceeded. Try again after ${new Date(bucket.resetAt).toISOString()}`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  protected abstract getKey(request: Request): string;
}
