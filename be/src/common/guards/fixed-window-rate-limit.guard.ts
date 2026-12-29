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

/** Counts requests per key in this process. Several servers would each keep their own count. */
@Injectable()
export abstract class FixedWindowRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();
  private nextSweepAt = 0;

  protected abstract readonly limit: number;
  protected readonly ttlMs = 60_000;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const key = this.getKey(request);
    const now = Date.now();
    this.sweep(now);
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

  /** Keys come from the URL, so without this anyone could grow the map until memory runs out. */
  private sweep(now: number) {
    if (now < this.nextSweepAt) {
      return;
    }
    this.nextSweepAt = now + this.ttlMs;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  protected abstract getKey(request: Request): string;
}
