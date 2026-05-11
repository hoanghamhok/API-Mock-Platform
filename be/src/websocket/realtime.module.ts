import { Module } from '@nestjs/common';
import { RequestLogGateway } from './request-log.gateway';

@Module({
  providers: [RequestLogGateway],
  exports: [RequestLogGateway],
})
export class RealtimeModule {}
