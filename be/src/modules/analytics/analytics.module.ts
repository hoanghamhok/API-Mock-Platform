import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsEvent } from '../../database/entities/analytics-event.entity';
import { MockRequestLog } from '../../database/entities/mock-request-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AnalyticsEvent, MockRequestLog])],
})
export class AnalyticsModule {}
